# Backend — Funcionamiento completo

## Stack

| Tecnología | Uso |
|------------|-----|
| NestJS | Framework principal |
| TypeScript | Lenguaje |
| Firebase Admin SDK | Persistencia en Firestore |
| mqtt (npm) | Cliente MQTT para HiveMQ |
| Socket.IO | WebSocket hacia el frontend |
| class-validator / class-transformer | Validación de DTOs |

---

## Arranque

`main.ts` hace tres cosas al iniciar:

```ts
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
app.enableCors({ origin: true });
await app.listen(process.env.PORT ?? 3000);
```

- **`whitelist: true`** — strip de cualquier campo que no esté declarado en el DTO. Si la ESP32 manda un campo extra, se ignora silenciosamente.
- **`transform: true`** — conversión automática de tipos. Un `?limit=100` en la URL llega como string pero NestJS lo convierte a número antes de pasarlo al controlador.
- **`cors origin: true`** — acepta peticiones de cualquier origen. En producción restringir a la URL del frontend.
- **Puerto**: del env `PORT`, o `3000` por defecto.

---

## Módulos registrados

```
AppModule
  ├── ConfigModule (global)     ← variables de entorno disponibles en todo el app
  ├── FirebaseModule            ← Firebase Admin SDK singleton
  ├── MqttModule                ← cliente HiveMQ (opt-in)
  ├── RealtimeModule            ← gateway Socket.IO
  ├── StationsModule            ← registro de estaciones
  ├── TelemetryModule           ← ingesta, persistencia y consultas de lecturas
  ├── AlertsModule              ← placeholder (sin lógica aún)
  └── WeatherModule             ← integración OpenWeather
```

El orden de importación no afecta el comportamiento — NestJS resuelve las dependencias entre módulos por inyección.

---

## Módulo Stations

Administra el registro de estaciones. **Una estación debe existir aquí antes de que el backend acepte cualquier telemetría de ese `stationId`.**

### Entidad

```ts
interface Station {
  id: string;           // único, coincide con STATION_ID del firmware
  name: string;
  enabled: boolean;     // false = rechaza telemetría sin eliminar la estación
  sensorProfile: string;
  location?: { lat: number; lng: number };
  createdAt?: string;
}
```

### Endpoints

```
GET  /stations               → lista todas las estaciones (ordenadas por createdAt)
POST /stations               → registra una nueva estación
GET  /stations/:stationId    → devuelve una estación por ID
```

### Validación del body en POST

```ts
class CreateStationDto {
  id: string;             // requerido
  name: string;           // requerido
  sensorProfile: string;  // requerido
  enabled?: boolean;      // opcional, default true
  location?: {            // opcional
    lat: number;
    lng: number;
  };
}
```

Campos adicionales son ignorados por `whitelist: true`.

### Use cases

| Use case | Qué hace | Operación en Firestore |
|----------|----------|----------------------|
| `CreateStationUseCase` | Registra la estación con `enabled: true` por defecto y `createdAt` actual | 1 escritura |
| `GetStationsUseCase` | Lista todas, ordenadas por `createdAt asc` | N lecturas |
| `GetStationUseCase` | Busca por ID, lanza `NotFoundException` si no existe | 1 lectura |

---

## Módulo Telemetry

El módulo central. Maneja los dos caminos de ingesta (MQTT y HTTP), persiste en Firestore y difunde por WebSocket.

### Endpoints

```
POST /stations/:stationId/readings          → guardar lectura (HTTP ingest)
GET  /stations/:stationId/latest            → última lectura
GET  /stations/:stationId/readings?limit=N  → historial (máx 500, default 100)
```

### DTO de ingesta

```ts
class CreateTelemetryDto {
  stationId: string;           // requerido
  timestamp?: string;          // opcional — si falta, el backend usa new Date()
  location?: {                 // opcional
    lat: number;
    lng: number;
  };
  sensors: SensorValueDto[];   // requerido, mínimo 1 elemento
}

class SensorValueDto {
  type: string;     // requerido — ej. "temperature", "uv_index"
  label?: string;   // opcional
  value: number;    // requerido
  unit: string;     // requerido — ej. "°C", "%", "UV"
}
```

`sensors` requiere al menos 1 elemento. Un array vacío es rechazado con 400.

### SaveTelemetryUseCase — flujo completo

Es el use case más importante del sistema. Lo llaman tanto el suscriptor MQTT como el controlador HTTP.

```
1. stations.findById(stationId)
   └── NotFoundException si no existe

2. station.enabled === true
   └── ForbiddenException si está deshabilitada

3. Buscar sensor de tipo "uv_index" en sensors[]
   └── classifyUvRisk(value) → "low" | "moderate" | "high" | "very_high" | "extreme"

4. Construir TelemetryReading:
   { ...dto, timestamp: dto.timestamp ?? now(), riskLevel }

5. telemetry.save(reading)
   └── Firestore si está configurado
   └── in-memory como fallback

6. realtime.emitTelemetry(stationId, saved)
   └── Socket.IO emite "stations/:stationId/telemetry" a todos los clientes
```

Si no hay sensor `uv_index` en el payload, `riskLevel` queda `undefined` en el documento guardado.

### Clasificación de riesgo UV

Definida como función pura en el dominio (`uv-index.vo.ts`), sin dependencias de framework:

| Valor UV | `riskLevel` |
|----------|------------|
| 0 – 2 | `low` |
| 3 – 5 | `moderate` |
| 6 – 7 | `high` |
| 8 – 10 | `very_high` |
| 11+ | `extreme` |

### GetHistoryUseCase

Delega directamente al repositorio. El límite máximo que acepta el repositorio es 500 — cualquier valor mayor se recorta a 500.

```
GET /stations/:stationId/readings?limit=200
→ telemetry.history(stationId, 200)
→ Firestore: orderBy('timestamp', 'desc').limit(200)
→ resultado invertido antes de devolver (más antiguo primero)
```

---

## Módulo Weather

Expone el clima actual de OpenWeather para una estación.

### Endpoint

```
GET /stations/:stationId/weather
```

### Flujo

```
1. telemetry.latest(stationId)
   └── NotFoundException si no hay lecturas todavía

2. Resolver coordenadas:
   a. sensors[] con type "gps_latitude" / "gps_longitude"
   b. location.lat / location.lng del payload
   └── NotFoundException si no hay coordenadas

3. OpenWeatherService.getCurrentWeather(lat, lng)
   └── Revisar caché en memoria (clave: "lat,lng" a 4 decimales)
   └── Cache hit → devolver sin llamar a la API
   └── Cache miss → GET api.openweathermap.org/data/2.5/weather
                  → guardar en caché con TTL (default 10 min)
```

---

## Módulo compartido — Firebase

`FirebaseService` inicializa el Admin SDK una sola vez al arrancar el módulo.

Acepta la private key de dos formas:
- `FIREBASE_PRIVATE_KEY`: valor directo con `\n` literales → los convierte a saltos de línea reales
- `FIREBASE_PRIVATE_KEY_BASE64`: clave en base64 → la decodifica

Si falta `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` o la private key, el servicio arranca sin inicializar Firestore. Los repositorios detectan `firestore === null` y usan el fallback en memoria automáticamente.

**El fallback en memoria no persiste entre reinicios.** Es solo para desarrollo local.

---

## Módulo compartido — MQTT

`MqttService` conecta a HiveMQ solo cuando se cumplen las dos condiciones:
- `MQTT_ENABLED=true`
- `MQTT_URL` configurado

Si cualquiera de los dos falta, el módulo carga sin error pero no establece conexión.

Comportamiento ante desconexión: `reconnectPeriod: 5000` — reintenta cada 5 segundos. Al reconectar, `resubscribeAll()` re-registra todos los topics suscritos (las suscripciones MQTT se pierden al caer la conexión TCP).

El módulo implementa su propio matching de wildcards `+` y `#` — no depende del broker para el despacho a handlers.

---

## Módulo compartido — Realtime (Socket.IO)

`RealtimeGateway` es un servidor Socket.IO con CORS abierto a cualquier origen.

```ts
emitTelemetry(stationId: string, reading: TelemetryReading) {
  this.server?.emit(`stations/${stationId}/telemetry`, reading);
}
```

Emite a **todos** los clientes conectados, no solo a los que están viendo esa estación. El frontend filtra por `stationId` suscribiéndose al evento específico (`stations/uv-station-001/telemetry`).

No hay rooms ni subscripciones por estación del lado del servidor — el filtrado es responsabilidad del cliente.

---

## Resumen de todos los endpoints

| Método | Ruta | Módulo | Descripción |
|--------|------|--------|-------------|
| `GET` | `/stations` | Stations | Listar todas las estaciones |
| `POST` | `/stations` | Stations | Registrar nueva estación |
| `GET` | `/stations/:id` | Stations | Obtener estación por ID |
| `POST` | `/stations/:id/readings` | Telemetry | Guardar lectura (HTTP ingest) |
| `GET` | `/stations/:id/latest` | Telemetry | Última lectura de la estación |
| `GET` | `/stations/:id/readings` | Telemetry | Historial paginado (`?limit=N`) |
| `GET` | `/stations/:id/weather` | Weather | Clima actual (OpenWeather + caché) |

---

## Fallbacks en cadena

El backend está diseñado para degradar gracefully. Nada explota si una integración no está configurada:

```
MQTT no configurado
  └── Solo HTTP ingest funciona. MQTT subscriber ni siquiera se registra.

Firebase no configurado
  └── Repositorios usan Map en memoria. Todo funciona, datos se pierden al reiniciar.

Firebase falla en runtime
  └── Cada operación de Firestore tiene try/catch propio.
      En caso de error, cae al fallback en memoria y loggea el error.

OpenWeather no configurada
  └── GET /weather lanza error 500. El resto del sistema no se ve afectado.
```

---

## Variables de entorno

```env
# Servidor
PORT=3000

# MQTT
MQTT_ENABLED=true
MQTT_URL=mqtts://tu-cluster.hivemq.cloud:8883
MQTT_USERNAME=tu-usuario
MQTT_PASSWORD=tu-contraseña
MQTT_CLIENT_ID=uv-station-backend          # opcional
MQTT_RECONNECT_MS=5000                     # opcional, default 5000
MQTT_CONNECT_TIMEOUT_MS=10000             # opcional, default 10000

# Firebase
FIREBASE_PROJECT_ID=tu-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@tu-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n..."
FIREBASE_PRIVATE_KEY_BASE64=<alternativa en base64>

# OpenWeather
OPENWEATHER_API_KEY=tu-api-key
OPENWEATHER_CACHE_TTL_MINUTES=10
```

---

## Cómo levantar el backend

```bash
cd backend
npm install
cp .env.example .env   # completar con credenciales reales
npm run start:dev      # modo desarrollo con hot reload
npm run build          # compilar
npm run start:prod     # producción (requiere build previo)
```

El backend arranca sin credenciales de Firebase ni MQTT configurados. En ese estado funciona con datos en memoria y sin ingesta MQTT — útil para desarrollo local sin acceso a las integraciones externas.
