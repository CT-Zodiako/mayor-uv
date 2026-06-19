# Visión general de la arquitectura del sistema

## Flujo de datos de alto nivel

```
ESP32 (PlatformIO)
  │
  ├── Telemetría MQTT  ──► HiveMQ Cloud (TLS 8883)
  │                             │
  │                             ▼
  │                    Backend NestJS (Render)
  │                      │       │
  │                      │       ├── WebSocket ──► Dashboard Angular (Firebase Hosting)
  │                      │       └── Firestore  ──► persistencia (Firebase)
  │
  └── Fallback HTTP ──────────► Backend NestJS (Render)
```

El backend es el único punto de integración. El frontend Angular nunca se conecta directamente a HiveMQ ni a Firebase — todos los datos fluyen a través de NestJS.

**Repositorios:**
- `mayor-uv`: firmware, frontend Angular, documentación.
- `mayor-uv-backend`: backend NestJS, Docker y configuración de Render.

## Componentes

| Componente | Tecnología | Hosting | Rol |
|------------|------------|---------|-----|
| Firmware | ESP32 + PlatformIO | Dispositivo físico | Leer sensores, publicar MQTT, HTTP opcional |
| Broker MQTT | HiveMQ Cloud (TLS) | HiveMQ Cloud | Bus de mensajes entre ESP32 y backend |
| Backend | NestJS | Render | Validar, persistir y difundir telemetría |
| Persistencia | Firebase / Firestore | Firebase | Almacenar metadatos de estaciones y lecturas |
| Tiempo real | Gateway Socket.IO | Render | Enviar lecturas en vivo a Angular |
| Frontend | Angular | Firebase Hosting | Dashboard responsive para operadores y analistas |

## Decisiones de diseño clave

- **Backend como punto de control**: solo NestJS habla con HiveMQ y Firestore. Las credenciales quedan del lado del servidor y el frontend se mantiene stateless.
- **MQTT es opt-in**: el backend arranca sin MQTT por defecto. Hay que setear `MQTT_ENABLED=true` y `MQTT_URL` para activar la suscripción a HiveMQ.
- **Fallback en memoria**: cuando faltan las credenciales de Firebase (desarrollo local), el backend usa repositorios en memoria para que el sistema siga funcionando.
- **Modelo dinámico de sensores**: los payloads de telemetría incluyen un array `sensors[]` en lugar de campos fijos, por lo que agregar nuevos tipos de sensores no requiere cambios de esquema.
- **Multi-estación desde el día uno**: cada payload y modelo de datos incluye `stationId`, por lo que agregar más nodos ESP32 es puramente aditivo.

## Estructura de topics MQTT

```
uv-station/{stationId}/telemetry   ← lecturas de sensores
uv-station/{stationId}/status      ← heartbeat / online-offline
uv-station/{stationId}/alerts      ← futuro: violaciones de umbral
```

El backend suscribe con wildcards:

```
uv-station/+/telemetry
uv-station/+/status
```

## Contrato del payload de telemetría

Este es el contrato compartido entre firmware, backend y frontend:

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

## Clasificación de riesgo UV

| Índice UV | Nivel de riesgo |
|-----------|----------------|
| 0–2 | bajo |
| 3–5 | moderado |
| 6–7 | alto |
| 8–10 | muy alto |
| 11+ | extremo |

La clasificación ocurre en la capa de dominio del backend (`uv-index.vo.ts`) y se incluye en cada emisión WebSocket.

## Documentación relacionada

- [Arquitectura del backend](./backend.md)
- [Arquitectura del firmware](./firmware.md)
- [Arquitectura del frontend](./frontend.md)
