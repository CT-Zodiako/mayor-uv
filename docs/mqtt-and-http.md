# MQTT y HTTP — Conexión e implementación

El sistema tiene dos caminos de ingesta: MQTT (principal) y HTTP (fallback). Ambos convergen en el mismo use case del backend. Este documento explica cómo funciona cada uno, cómo están implementados y qué sucede cuando ambos están activos.

---

## El principio fundamental

```
ESP32 ──── MQTT ────► HiveMQ Cloud ──► NestJS
ESP32 ──── HTTP ─────────────────────► NestJS
                                          │
                                          ▼
                                  SaveTelemetryUseCase
                                  (procesamiento idéntico)
```

El backend no sabe ni le importa por qué camino llegó una lectura. Ambos llaman al mismo use case, la misma validación, el mismo repositorio, la misma difusión WebSocket.

---

## Camino MQTT

### Qué es MQTT

MQTT es un protocolo ligero de publicación/suscripción diseñado para dispositivos con recursos limitados. Usa un **broker** (HiveMQ en este sistema) como hub de mensajes. Los publicadores envían mensajes a un **topic**. Los suscriptores reciben mensajes de los topics que están observando. Ninguno de los lados necesita conocer al otro — el broker los desacopla.

```
ESP32 (publicador) ──► HiveMQ (broker) ──► NestJS (suscriptor)
```

### Lado ESP32 — firmware

El firmware usa la librería `PubSubClient` sobre un socket WiFi asegurado con TLS (`WiFiClientSecure`).

**Setup** (`MqttClient.cpp`):

```cpp
static WiFiClientSecure secureWifiClient;
static PubSubClient mqtt(secureWifiClient);

void setupMqtt() {
  secureWifiClient.setInsecure();   // MVP: omite la validación del certificado CA
  mqtt.setBufferSize(4096);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);  // HiveMQ Cloud, puerto 8883
}
```

`setInsecure()` significa que el firmware conecta sobre TLS (encriptado) pero no verifica el certificado del broker. La conexión está encriptada pero no autenticada. Para producción, reemplazar esto con certificate pinning del CA.

**Conexión** (`MqttClient.cpp`):

```cpp
bool ensureMqttConnected() {
  if (mqtt.connected()) {
    mqtt.loop();   // procesar mensajes entrantes y ping de keep-alive
    return true;
  }

  // clientId = "uv-station-001-a3f9c2" (stationId + hex del MAC address)
  String clientId = String(STATION_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);

  bool connected = strlen(MQTT_USERNAME) > 0
    ? mqtt.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD)
    : mqtt.connect(clientId.c_str());

  return connected;
}
```

El `clientId` incluye el MAC address de la ESP32 para que cada dispositivo tenga un identificador único globalmente en el broker. Si dos estaciones usaran el mismo `clientId`, HiveMQ desconectaría a una cuando la otra conectara.

`mqtt.loop()` debe llamarse en cada iteración del loop principal para procesar mensajes entrantes y enviar pings de keep-alive. Si no se llama con suficiente frecuencia, el broker desconecta al cliente.

**Publicar telemetría** (`MqttClient.cpp`):

```cpp
bool publishTelemetry(JsonDocument& payload) {
  if (!ensureMqttConnected()) return false;

  String body;
  serializeJson(payload, body);

  // topic: "uv-station/uv-station-001/telemetry"
  bool published = mqtt.publish(telemetryTopic(), body.c_str());
  return published;
}
```

**Publicar heartbeat de estado** (`MqttClient.cpp`):

```cpp
bool publishStatus() {
  if (!ensureMqttConnected()) return false;

  StaticJsonDocument<256> status;
  status["stationId"] = STATION_ID;
  status["status"]    = "online";
  status["uptimeMs"]  = millis();
  status["wifiRssi"]  = WiFi.RSSI();       // intensidad de señal
  status["freeHeap"]  = ESP.getFreeHeap(); // RAM libre en bytes

  String body;
  serializeJson(status, body);

  // retained=true le dice a HiveMQ que guarde el último mensaje para que
  // los nuevos suscriptores vean el estado actual de inmediato
  bool published = mqtt.publish(statusTopic(), body.c_str(), true);
  return published;
}
```

El mensaje de estado se publica con el flag **retained** (`true`). Esto le indica a HiveMQ que conserve el último mensaje de ese topic para que cualquier nuevo suscriptor vea el estado actual de inmediato.

**Loop principal** (`main.cpp`):

```cpp
void loop() {
  ensureMqttConnected();   // reconectar si se cayó, llamar mqtt.loop()

  unsigned long now = millis();

  if (now - lastTelemetryAt >= TELEMETRY_INTERVAL_MS) {   // cada 10s
    lastTelemetryAt = now;
    publishReading();   // leer sensores → construir payload → publicar MQTT
  }

  if (now - lastStatusAt >= STATUS_INTERVAL_MS) {   // cada 30s
    lastStatusAt = now;
    publishStatus();
  }
}
```

### Lado NestJS — backend

**MqttService** (`shared/mqtt/mqtt.service.ts`) administra la conexión a HiveMQ usando la librería npm `mqtt`.

**Guard de arranque** — MQTT solo se activa cuando se cumplen ambas condiciones:

```ts
onModuleInit() {
  const enabled = this.config.get<string>('MQTT_ENABLED');
  const url     = this.config.get<string>('MQTT_URL');

  // Requiere MQTT_ENABLED=true Y MQTT_URL configurado. Si falta alguno → omitir.
  if (enabled?.toLowerCase() !== 'true' || !url) {
    this.logger.warn('MQTT deshabilitado...');
    return;
  }

  this.client = connect(url, {
    clientId: `uv-station-backend-${Math.random().toString(16).slice(2)}`,
    reconnectPeriod: 5000,    // reintentar cada 5s ante desconexión
    connectTimeout: 10000,
    clean: true,
  });

  this.client.on('connect', () => this.resubscribeAll());
  this.client.on('message', (topic, payload) => void this.dispatch(topic, payload));
  this.client.on('reconnect', () => this.logger.warn('Reconectando...'));
  this.client.on('error', (error) => this.logger.error(error.message));
}
```

`reconnectPeriod: 5000` hace que la librería mqtt reintente la conexión automáticamente cada 5 segundos si se cae. `resubscribeAll()` re-registra todas las suscripciones de topics después de cada reconexión exitosa, porque las suscripciones se pierden cuando cae la conexión.

**Matching de wildcards** — `MqttService` implementa su propio matching de patrones `+` y `#` en lugar de depender del enrutamiento del broker:

```ts
private matches(pattern: string, topic: string): boolean {
  const patternParts = pattern.split('/');
  const topicParts   = topic.split('/');

  for (let index = 0; index < patternParts.length; index++) {
    const p = patternParts[index];
    const t = topicParts[index];

    if (p === '#') return true;             // # matchea todo lo que sigue
    if (t === undefined) return false;      // el topic es más corto que el patrón
    if (p !== '+' && p !== t) return false; // + matchea cualquier segmento único
  }

  return patternParts.length === topicParts.length;
}
```

Esto permite que múltiples handlers suscriban a diferentes patrones y todos reciban el dispatch correctamente.

**MqttTelemetrySubscriber** (`telemetry/infrastructure/mqtt-telemetry.subscriber.ts`) registra dos handlers al arrancar el módulo:

```ts
onModuleInit() {
  const telemetryTopic = 'uv-station/+/telemetry';
  const statusTopic    = 'uv-station/+/status';

  this.mqtt.subscribe(telemetryTopic, async (topic, payload) => {
    const dto = await this.parseTelemetryPayload(topic, payload);
    if (!dto) return;   // JSON inválido o validación fallida → descartar silenciosamente
    await this.saveTelemetry.execute(dto);
  });

  this.mqtt.subscribe(statusTopic, (topic, payload) => {
    this.logStatusPayload(topic, payload);   // loggea estado online/offline
  });
}
```

**Parseo y validación del payload**:

```ts
private async parseTelemetryPayload(topic, payload) {
  const parsed = JSON.parse(payload.toString());
  const dto    = plainToInstance(CreateTelemetryDto, parsed);
  const errors = await validate(dto, { whitelist: true });

  if (errors.length) {
    this.logger.warn(`Telemetría MQTT inválida en ${topic}: ...`);
    return null;
  }

  // Verificación cruzada: stationId en el topic vs stationId en el body JSON
  const topicStationId = topic.split('/')[1];
  if (topicStationId && dto.stationId !== topicStationId) {
    this.logger.warn(`Mismatch de stationId. Payload=${dto.stationId}, topic=${topicStationId}. Usando payload.`);
  }

  return dto;
}
```

El suscriptor valida el payload contra `CreateTelemetryDto` usando `class-validator`. Si la validación falla, la lectura se descarta y se loggea un warning — nunca llega al use case. También verifica que el `stationId` en el path del topic coincida con el `stationId` en el body JSON. Si difieren, se loggea un warning pero se usa el stationId del payload.

---

## Camino HTTP

### Qué es

El camino HTTP es una llamada REST directa de la ESP32 al backend NestJS, saltando HiveMQ por completo. Es un fallback para situaciones donde MQTT no está disponible o el broker es inalcanzable.

```
ESP32 ──── POST /stations/{stationId}/readings ────► NestJS
```

### Lado ESP32 — firmware

`HttpClient.cpp` usa la librería `HTTPClient` de Arduino:

```cpp
bool postTelemetry(JsonDocument& payload) {
  if (String(HTTP_TELEMETRY_URL).length() == 0) {
    return false;   // deshabilitado si la URL no está configurada
  }

  HTTPClient http;
  String body;
  serializeJson(payload, body);

  http.begin(HTTP_TELEMETRY_URL);   // ej. "http://192.168.1.x:3000/stations/uv-station-001/readings"
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  http.end();

  return code >= 200 && code < 300;
}
```

**Es opt-in**. En `main.cpp`, la llamada HTTP está comentada por defecto:

```cpp
void publishReading() {
  // ...construir payload...
  publishTelemetry(payload);    // MQTT — siempre activo
  // postTelemetry(payload);    // HTTP — descomentar para habilitar fallback
}
```

Para habilitarlo, setear `HTTP_TELEMETRY_URL` en `wifi_credentials.h` y descomentar la llamada.

### Lado NestJS — backend

`TelemetryController` expone el endpoint:

```ts
@Controller('stations/:stationId')
export class TelemetryController {

  @Post('readings')
  save(@Param('stationId') stationId: string, @Body() dto: CreateTelemetryDto) {
    return this.saveTelemetry.execute({ ...dto, stationId });
  }
}
```

El `stationId` viene del path de la URL y sobreescribe lo que venga en el body del request. Esto evita que un dispositivo envíe lecturas bajo la identidad de otra estación.

---

## Procesamiento compartido — SaveTelemetryUseCase

Tanto MQTT como HTTP llegan al mismo use case:

```ts
async execute(dto: CreateTelemetryDto): Promise<TelemetryReading> {
  // 1. La estación debe existir
  const station = await this.stations.findById(dto.stationId);
  if (!station) throw new NotFoundException(`Estación ${dto.stationId} no registrada.`);

  // 2. La estación debe estar habilitada
  if (!station.enabled) throw new ForbiddenException(`Estación ${dto.stationId} deshabilitada.`);

  // 3. Clasificar riesgo UV a partir del valor del sensor uv_index
  const uvIndex  = dto.sensors.find(s => s.type === 'uv_index')?.value;
  const reading  = {
    ...dto,
    timestamp: dto.timestamp ?? new Date().toISOString(),
    riskLevel: typeof uvIndex === 'number' ? classifyUvRisk(uvIndex) : undefined,
  };

  // 4. Persistir (Firestore o fallback en memoria)
  const saved = await this.telemetry.save(reading);

  // 5. Difundir a Angular via Socket.IO
  this.realtime.emitTelemetry(saved.stationId, saved);

  return saved;
}
```

El procesamiento es secuencial e idéntico independientemente del origen:

| Paso | Qué sucede |
|------|-----------|
| 1 | Consulta al registro de estaciones — estaciones desconocidas son rechazadas |
| 2 | Verificación de habilitación — estaciones deshabilitadas son rechazadas |
| 3 | Clasificación de riesgo UV agregada a la lectura |
| 4 | Guardado en Firestore (o en memoria si Firebase no está configurado) |
| 5 | Emitido via Socket.IO a todos los clientes Angular conectados |

---

## Comparación MQTT vs HTTP

| Aspecto | MQTT | HTTP |
|---------|------|------|
| Protocolo | Publicación/suscripción via broker | Petición/respuesta directa |
| Latencia | ~50–200ms (salto por broker) | ~10–100ms (directo) |
| Broker requerido | Sí — HiveMQ Cloud | No |
| Tipo de conexión | TCP persistente + TLS | Una petición por lectura |
| Reconexión | Automática, incorporada al cliente | Sin estado, reintentada en firmware |
| Opt-in backend | `MQTT_ENABLED=true` + `MQTT_URL` | Siempre activo |
| Opt-in firmware | Activo por defecto | Comentado en `main.cpp` |
| Soporte multi-estación | Natural (topic con wildcard) | Sí (stationId en URL) |
| Mejor para | Operación normal | MQTT no disponible o desarrollo local |

---

## Comportamiento ante fallas y reconexión

### La ESP32 pierde la conexión MQTT

`ensureMqttConnected()` se llama en cada iteración del loop. Si la conexión cae, `PubSubClient` reintenta automáticamente. Las lecturas programadas durante la ventana de desconexión se pierden (sin buffer local en el MVP).

### El backend pierde la conexión MQTT

`MqttService` tiene `reconnectPeriod: 5000` — la librería mqtt reintenta cada 5 segundos. Después de reconectar, `resubscribeAll()` restaura todas las suscripciones de topics. Las lecturas publicadas a HiveMQ mientras el backend estaba desconectado se pierden (QoS 0 — sin persistencia del lado del broker).

### Firebase no configurado

`SaveTelemetryUseCase` llama a `this.telemetry.save()`. Si faltan las credenciales de Firebase, se inyecta un repositorio en memoria. La lectura igualmente se procesa y se difunde via WebSocket, pero se pierde al reiniciar el backend.

### MQTT deshabilitado en el backend

El endpoint HTTP sigue activo. Si la ESP32 tiene `postTelemetry` habilitado, las lecturas siguen llegando por `POST /stations/:stationId/readings`.
