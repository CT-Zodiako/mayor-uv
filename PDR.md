# UV Station MVP — Product Requirements Document

This document defines the MVP for a multi-station UV monitoring system using ESP32 nodes, NestJS, Angular, HiveMQ MQTT, Firebase, PlatformIO, Angular Material, Tailwind CSS, and Apache ECharts.

## 1. Product goal

Build a responsive realtime UV station dashboard that can receive sensor data from one or more ESP32 nodes, show live measurements, and persist historical readings for later analysis.

The system must support an initial station with:

| Sensor | ESP32 pin | Measurement |
|--------|-----------|-------------|
| DHT11 / DHT22 | GPIO 4 | Temperature and humidity |
| ML8511 | GPIO 35 | UV analog reading / estimated UV index |

The architecture must allow adding more ESP32 stations later, either with the same sensors or with different sensor profiles.

## 2. Recommended architecture

```text
ESP32 Station Node
  ├── MQTT telemetry/status → HiveMQ Broker → NestJS Backend → WebSocket → Angular Dashboard
  └── HTTP fallback/save    → NestJS Backend → Firebase / Firestore
```

The backend is the central control point. The frontend must not connect directly to Firebase or HiveMQ in the MVP.

## 3. MVP scope

### In scope

- ESP32 firmware managed with PlatformIO.
- WiFi connection from ESP32.
- Sensor reading from DHT11/DHT22 and ML8511.
- MQTT telemetry publishing through HiveMQ.
- HTTP telemetry endpoint in NestJS.
- Firebase / Firestore persistence.
- Realtime dashboard updates through WebSocket.
- Responsive Angular dashboard.
- Multi-station data model using `stationId`.
- Dynamic sensor list per station.
- Station list, latest readings, and historical chart view.

### Out of scope for MVP

- Real GPS module integration.
- Automatic device provisioning.
- Native mobile app.
- Advanced authentication/roles.
- Predictive analytics.
- OTA firmware updates.
- Complex alert notification channels such as email, SMS, or WhatsApp.

## 4. Main users

| User | Need |
|------|------|
| Operator | See current UV, temperature, humidity, and station status in realtime. |
| Maintainer | Add or configure ESP32 stations. |
| Analyst | Review historical sensor readings. |

## 5. Station and sensor model

The system must be designed as multi-station from the beginning.

Each ESP32 node has a unique `stationId`:

```text
uv-station-001
uv-station-002
uv-station-003
```

Each telemetry payload should include dynamic sensors:

```json
{
  "stationId": "uv-station-001",
  "timestamp": "2026-06-17T12:00:00Z",
  "location": {
    "lat": -34.6,
    "lng": -58.4
  },
  "sensors": [
    {
      "type": "temperature",
      "label": "Temperature",
      "value": 25.4,
      "unit": "°C"
    },
    {
      "type": "humidity",
      "label": "Humidity",
      "value": 61,
      "unit": "%"
    },
    {
      "type": "uv_index",
      "label": "UV Index",
      "value": 4.2,
      "unit": "UV"
    }
  ]
}
```

This avoids hardcoding only `temperature`, `humidity`, and `uvIndex` in the dashboard and backend.

## 6. MQTT topic design

Use station-specific topics:

```text
uv-station/{stationId}/telemetry
uv-station/{stationId}/status
uv-station/{stationId}/alerts
```

Examples:

```text
uv-station/uv-station-001/telemetry
uv-station/uv-station-002/telemetry
```

NestJS should subscribe with wildcards:

```text
uv-station/+/telemetry
uv-station/+/status
```

## 7. Backend requirements

### Backend technology

- Framework: NestJS
- Architecture: layered architecture / simplified Clean Architecture
- Persistence: Firebase / Firestore
- Realtime delivery: WebSocket gateway
- MQTT broker: HiveMQ

### Backend layers

```text
src/
  modules/
    stations/
    telemetry/
    alerts/
  shared/
    config/
    firebase/
    mqtt/
    realtime/
```

Example module structure:

```text
telemetry/
  presentation/
    telemetry.controller.ts
    telemetry.gateway.ts
  application/
    use-cases/
      save-telemetry.use-case.ts
      get-latest-reading.use-case.ts
      get-history.use-case.ts
  domain/
    entities/
      sensor-reading.entity.ts
    value-objects/
      uv-index.vo.ts
    repositories/
      telemetry.repository.ts
  infrastructure/
    firebase-telemetry.repository.ts
    mqtt-telemetry.subscriber.ts
  dto/
    create-telemetry.dto.ts
    telemetry-response.dto.ts
```

### API endpoints

Minimum REST endpoints:

```http
GET /stations
POST /stations
GET /stations/:stationId
GET /stations/:stationId/latest
GET /stations/:stationId/readings
POST /stations/:stationId/readings
```

### Backend responsibilities

- Validate incoming telemetry.
- Verify that `stationId` exists and is enabled.
- Save readings to Firestore.
- Broadcast latest readings to Angular through WebSocket.
- Track station online/offline status.
- Classify UV risk level.

## 8. Frontend requirements

### Frontend technology

- Framework: Angular
- UI components: Angular Material
- Styling/layout: Tailwind CSS
- Charts: Apache ECharts with Angular wrapper
- State/data flow: RxJS and/or Angular Signals

### Frontend architecture

Use feature-based architecture with data-access separation:

```text
src/app/
  core/
    config/
    interceptors/
    guards/
    services/
  shared/
    components/
    pipes/
    utils/
  layout/
    shell/
    navbar/
    sidebar/
  data-access/
    api/
    realtime/
    models/
  features/
    dashboard/
    history/
    stations/
    alerts/
```

### Main screens

| Screen | Purpose |
|--------|---------|
| Station list | Show all registered stations and online/offline status. |
| Dashboard | Show realtime readings for the selected station. |
| History | Show historical charts by sensor and date range. |
| Alerts | Show UV risk or sensor/device issues. |
| Station detail | Show station metadata, location, and configured sensors. |

### Dashboard UI components

- `sensor-card`
- `uv-risk-badge`
- `station-status-chip`
- `realtime-chart`
- `history-chart`
- `station-selector`
- `empty-state`
- `loading-state`

### Responsive behavior

The dashboard must work on:

- Mobile: single-column cards.
- Tablet: two-column grid.
- Desktop: multi-column dashboard with charts.

Suggested Tailwind layout:

```html
<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
  <app-sensor-card />
</div>
```

## 9. Firmware requirements

### PlatformIO structure

```text
firmware/
  platformio.ini
  src/
    main.cpp
    config/
      station_config.h
      wifi_credentials.h
    sensors/
      Sensor.h
      DhtSensor.h
      DhtSensor.cpp
      Ml8511Sensor.h
      Ml8511Sensor.cpp
    network/
      WifiManager.h
      MqttClient.h
      HttpClient.h
    telemetry/
      TelemetryPayload.h
```

### Firmware behavior

- Connect to WiFi.
- Read DHT sensor from GPIO 4.
- Read ML8511 analog value from GPIO 35.
- Convert ML8511 raw ADC value into voltage and estimated UV index.
- Publish telemetry through MQTT.
- Optionally send HTTP telemetry to backend.
- Send device status/heartbeat.
- Reconnect automatically if WiFi or MQTT disconnects.

### Station configuration

Each ESP32 should define:

```cpp
#define STATION_ID "uv-station-001"
#define STATION_NAME "Main UV Station"
#define SENSOR_PROFILE "uv-dht"
```

## 10. Firebase / Firestore structure

Suggested structure:

```text
stations/
  {stationId}/
    metadata
    readings/
      {readingId}
```

Station metadata example:

```json
{
  "id": "uv-station-001",
  "name": "Main UV Station",
  "enabled": true,
  "sensorProfile": "uv-dht",
  "location": {
    "lat": -34.6,
    "lng": -58.4
  },
  "createdAt": "2026-06-17T12:00:00Z"
}
```

Reading example:

```json
{
  "timestamp": "2026-06-17T12:00:00Z",
  "sensors": [
    {
      "type": "temperature",
      "value": 25.4,
      "unit": "°C"
    },
    {
      "type": "humidity",
      "value": 61,
      "unit": "%"
    },
    {
      "type": "uv_index",
      "value": 4.2,
      "unit": "UV"
    }
  ]
}
```

## 11. UV risk classification

Suggested UV risk rules:

| UV index | Risk level |
|----------|------------|
| 0 - 2 | low |
| 3 - 5 | moderate |
| 6 - 7 | high |
| 8 - 10 | very_high |
| 11+ | extreme |

The backend should classify and expose the risk level to the frontend.

## 12. Acceptance criteria

### Firmware

- [ ] ESP32 reads DHT and ML8511 values.
- [ ] ESP32 publishes MQTT telemetry with `stationId`.
- [ ] ESP32 sends status heartbeat.
- [ ] PlatformIO can build and upload firmware.

### Backend

- [ ] NestJS receives MQTT telemetry from HiveMQ.
- [ ] NestJS accepts HTTP telemetry posts.
- [ ] Telemetry is validated before storage.
- [ ] Readings are saved in Firestore by station.
- [ ] Latest readings are emitted through WebSocket.
- [ ] Stations can be listed and queried.

### Frontend

- [ ] Angular shows registered stations.
- [ ] Dashboard displays realtime sensor cards.
- [ ] Dashboard layout is responsive.
- [ ] Historical chart loads readings from backend.
- [ ] UI uses Angular Material, Tailwind CSS, and Apache ECharts.

## 13. Implementation phases

### Phase 1 — Firmware baseline

- Read DHT and ML8511.
- Log readings through serial.
- Publish MQTT telemetry.

### Phase 2 — Backend baseline

- Create NestJS modules.
- Connect to HiveMQ.
- Save telemetry to Firebase.
- Expose station and telemetry APIs.

### Phase 3 — Frontend baseline

- Create Angular layout.
- Add Angular Material and Tailwind CSS.
- Build station list and dashboard.
- Connect WebSocket realtime stream.

### Phase 4 — Multi-station readiness

- Add station registration.
- Add sensor profiles.
- Render dashboard cards dynamically.

### Phase 5 — Quality improvements

- Add validation, error states, and offline status.
- Improve ML8511 calibration.
- Add historical filters and better charts.

## 14. Key technical decisions

| Area | Decision |
|------|----------|
| Backend architecture | Layered Clean Architecture style in NestJS |
| Frontend architecture | Angular feature-based architecture |
| UI library | Angular Material |
| Styling | Tailwind CSS |
| Charts | Apache ECharts |
| Realtime | MQTT from ESP32 to backend, WebSocket from backend to Angular |
| Persistence | Firebase / Firestore through NestJS |
| Device identity | Required `stationId` per ESP32 |
| Sensor model | Dynamic sensor array, not fixed columns |

## 15. Next step

Start with the repository structure:

```text
firmware/
backend/
frontend/
docs/
```

Then implement the firmware telemetry payload first, because it defines the contract that the backend and frontend will consume.
