# Flujo del sistema

## Recorrido de telemetría de extremo a extremo

Este documento traza una lectura de sensor desde la ESP32 hasta el dashboard Angular.

```
[ESP32]
  │  1. Leer sensores (DHT, ML8511, ...)
  │  2. Construir payload JSON
  │  3. Publicar vía MQTT sobre TLS
  ▼
[HiveMQ Cloud :8883]
  │  4. Enrutar mensaje a suscriptores
  ▼
[Backend NestJS]
  │  5. MqttTelemetrySubscriber recibe el payload
  │  6. SaveTelemetryUseCase valida la estación
  │  7. El repositorio persiste la lectura (Firestore o memoria)
  │  8. RealtimeGateway emite evento WebSocket
  ▼
[Dashboard Angular]
     9. TelemetrySocketService recibe el evento
    10. DashboardComponent actualiza las tarjetas de sensores
```

---

## Desglose paso a paso

### Paso 1 — Lectura de sensores (ESP32)

Cada N segundos, `main.cpp` itera el vector de sensores y llama a `read()` en cada uno:

```cpp
for (Sensor* sensor : sensors) {
  readings.push_back(sensor->read());
}
```

Cada `SensorReading` incluye `type`, `label`, `value` y `unit`.

### Paso 2 — Construcción del payload (ESP32)

`TelemetryPayload` ensambla las lecturas en el contrato JSON compartido:

```json
{
  "stationId": "uv-station-001",
  "timestamp": "2026-06-17T12:00:00Z",
  "location": { "lat": -34.6, "lng": -58.4 },
  "sensors": [
    { "type": "temperature", "label": "Temperature", "value": 25.4, "unit": "°C" },
    { "type": "humidity",    "label": "Humidity",    "value": 61,   "unit": "%" },
    { "type": "uv_index",   "label": "UV Index",    "value": 4.2,  "unit": "UV" }
  ]
}
```

### Paso 3 — Publicación MQTT (ESP32 → HiveMQ)

`MqttClient` publica el string JSON en:

```
uv-station/uv-station-001/telemetry
```

La conexión usa TLS en el puerto 8883 con credenciales de `wifi_credentials.h`.

### Paso 4 — Enrutamiento de mensajes (HiveMQ)

HiveMQ recibe el mensaje MQTT y lo enruta a todos los suscriptores activos en ese topic. El backend suscribe con wildcard para recibir telemetría de todas las estaciones:

```
uv-station/+/telemetry
```

### Paso 5 — El suscriptor recibe el payload (NestJS)

`MqttTelemetrySubscriber` escucha el topic MQTT. Cuando llega un mensaje, parsea el JSON y llama a `SaveTelemetryUseCase`:

```
MqttTelemetrySubscriber
  └── parsear JSON
  └── SaveTelemetryUseCase.execute(stationId, payload)
```

Este camino solo se ejecuta cuando `MQTT_ENABLED=true` está en el entorno. Si MQTT está desactivado, el único camino de ingesta es el endpoint HTTP `POST /stations/:stationId/readings`.

### Paso 6 — Validación (use case NestJS)

`SaveTelemetryUseCase` ejecuta dos verificaciones antes de aceptar la lectura:

1. **La estación existe** — consulta el registro de estaciones. Si no se encuentra el `stationId`, la lectura es rechazada.
2. **La estación está habilitada** — el documento de la estación debe tener `enabled: true`. Las estaciones deshabilitadas se descartan silenciosamente.

Esto evita lecturas huérfanas de dispositivos no registrados o dados de baja.

### Paso 7 — Persistencia (NestJS → Firestore)

La lectura validada se pasa a `TelemetryRepository.save()`. Existen dos implementaciones:

| Implementación | Cuándo se activa |
|----------------|-----------------|
| `FirebaseTelemetryRepository` | `FIREBASE_PROJECT_ID` está configurado en el entorno |
| Repositorio en memoria | Sin credenciales de Firebase (desarrollo local) |

Ruta del documento en Firestore:

```
stations/{stationId}/readings/{readingId}
```

### Paso 8 — Difusión WebSocket (NestJS → Angular)

Después de guardar, `SaveTelemetryUseCase` llama a `RealtimeGateway.emit()` con la lectura. El gateway Socket.IO difunde un evento `telemetry` a todos los clientes conectados:

```json
{
  "event": "telemetry",
  "data": {
    "stationId": "uv-station-001",
    "timestamp": "...",
    "uvRisk": "moderate",
    "sensors": [...]
  }
}
```

Nota: el gateway agrega `uvRisk` (clasificado a partir del valor `uv_index`) antes de difundir.

### Paso 9 — Recepción WebSocket (Angular)

`TelemetrySocketService` mantiene una única conexión Socket.IO al backend. Expone un observable tipado:

```ts
telemetry$: Observable<SensorReading>
```

Los componentes suscriben a este stream. Ante desconexión, el servicio reconecta automáticamente.

### Paso 10 — Actualización del dashboard (Angular)

`DashboardComponent` suscribe a `telemetry$` y filtra por el `stationId` seleccionado. Cada emisión actualiza la lista de tarjetas de sensores. El `realtime-chart` agrega el nuevo punto de datos a la serie en vivo de ECharts.

---

## Camino alternativo HTTP

Si MQTT no está disponible o la ESP32 no puede llegar a HiveMQ, el firmware puede hacer POST directamente al backend:

```
ESP32
  └── POST /stations/uv-station-001/readings
        └── TelemetryController
              └── SaveTelemetryUseCase  (mismo flujo desde el paso 6)
```

El resto del flujo (validación → persistencia → WebSocket) es idéntico.

---

## Camino del heartbeat de estado

En paralelo con la telemetría, el firmware publica un heartbeat cada N segundos:

```
uv-station/uv-station-001/status  →  { "online": true, "timestamp": "..." }
```

El backend usa esto para rastrear el estado online/offline por estación. El frontend lo muestra como el `station-status-chip` (verde/gris).

---

## Modos de falla

| Falla | Comportamiento |
|-------|---------------|
| La ESP32 pierde WiFi | Reconecta automáticamente via `WifiManager`; las lecturas se pierden o se descartan hasta reconectar |
| La ESP32 pierde MQTT | Reconecta automáticamente via `MqttClient`; puede caer al fallback HTTP |
| MQTT deshabilitado en backend | Solo el camino de ingesta HTTP está activo |
| Firebase no configurado | Se usa el repositorio en memoria; los datos se pierden al reiniciar |
| El backend se reinicia | Los clientes Socket.IO reconectan automáticamente; no se pierden lecturas si se usa Firestore |
| `stationId` desconocido | Lectura rechazada a nivel de use case; la estación debe registrarse primero |
