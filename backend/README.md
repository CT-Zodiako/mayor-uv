# UV Station Backend

NestJS backend for the UV Station MVP. It receives ESP32 telemetry over MQTT or HTTP, persists readings to Firestore when Firebase is configured, and emits realtime updates to Angular over WebSocket.

## Architecture

The backend preserves layered module boundaries:

- `presentation`: HTTP controllers, WebSocket gateway, MQTT subscribers.
- `application`: use-cases such as save telemetry and get history.
- `domain`: entities, value objects, and repository contracts.
- `infrastructure`: Firebase/Firestore and HiveMQ adapters.

## Setup

```bash
cd backend
npm install
cp .env.example .env
npm run start:dev
```

Do not commit real Firebase service account values or MQTT credentials.

## Environment variables

### Server

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `3000` | HTTP/WebSocket server port. |
| `NODE_ENV` | `development` | Runtime environment. |

### MQTT / HiveMQ

| Variable | Default | Purpose |
|----------|---------|---------|
| `MQTT_ENABLED` | `false` by omission | Must be set to `true` to connect to MQTT. This avoids accidentally accepting public broker traffic. |
| `MQTT_URL` | none | HiveMQ broker URL. Use `mqtts://...:8883` for TLS brokers. Required when MQTT is enabled. |
| `MQTT_CLIENT_ID` | generated | MQTT client id. |
| `MQTT_USERNAME` | empty | HiveMQ username when required. |
| `MQTT_PASSWORD` | empty | HiveMQ password when required. |
| `MQTT_TELEMETRY_TOPIC` | `uv-station/+/telemetry` | Topic subscription for station telemetry. |
| `MQTT_STATUS_TOPIC` | `uv-station/+/status` | Topic subscription for station status/heartbeat. |
| `MQTT_RECONNECT_MS` | `5000` | Reconnect interval. |
| `MQTT_CONNECT_TIMEOUT_MS` | `10000` | Connect timeout. |

### Firebase Admin / Firestore

| Variable | Required for Firestore | Purpose |
|----------|------------------------|---------|
| `FIREBASE_PROJECT_ID` | yes | Firebase project id. |
| `FIREBASE_CLIENT_EMAIL` | yes | Service account client email. |
| `FIREBASE_PRIVATE_KEY_BASE64` | one private key option | Base64-encoded service account private key. Preferred for local `.env`. |
| `FIREBASE_PRIVATE_KEY` | one private key option | Raw private key with escaped newlines. Keep empty in committed examples. |

If Firebase variables are missing or invalid, repositories automatically use in-memory fallback storage. This keeps local development and `npm run build` working without secrets.

## MQTT flow

Default subscriptions:

```text
uv-station/+/telemetry
uv-station/+/status
```

Telemetry payloads are parsed, validated with the same DTO shape as HTTP, checked against registered/enabled stations, saved through `SaveTelemetryUseCase`, and emitted via `RealtimeGateway`.

Status payloads are parsed and logged safely for observability. They are not persisted yet.

## HTTP telemetry flow

```http
POST /stations/:stationId/readings
```

The HTTP endpoint also calls `SaveTelemetryUseCase`, so HTTP and MQTT persistence both classify UV risk, save through the repository, and emit realtime WebSocket events.

## Firestore structure

```text
stations/{stationId}
stations/{stationId}/readings/{readingId}
```

## Local fallback behavior

- Missing MQTT config: MQTT stays disabled. Set both `MQTT_ENABLED=true` and `MQTT_URL` to connect.
- Missing Firebase config: uses in-memory station and telemetry repositories.
- Failed Firestore operation: logs the error and falls back to in-memory storage for that operation.

## Build

```bash
npm run build
```
