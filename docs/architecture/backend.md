# Arquitectura del backend

**Framework**: NestJS  
**Estilo**: Arquitectura limpia en capas  
**Runtime**: Node.js

## Estructura de módulos

```
src/
  modules/
    stations/       ← registro de estaciones (CRUD)
    telemetry/      ← ingesta, almacenamiento y difusión de telemetría
    alerts/         ← futuro: alertas por umbral
  shared/
    firebase/       ← singleton del Firebase Admin SDK
    mqtt/           ← cliente MQTT HiveMQ (opt-in)
    realtime/       ← gateway WebSocket Socket.IO
  app.module.ts
  main.ts
```

## Desglose de capas

Cada módulo de feature sigue la misma estructura de cuatro capas:

```
{modulo}/
  presentation/         ← controladores HTTP, handlers WebSocket
  application/
    use-cases/          ← un archivo por operación de negocio
  domain/
    entities/           ← tipos de datos centrales, sin dependencias de framework
    value-objects/      ← primitivas validadas (ej. UvIndex)
    repositories/       ← solo interfaces (sin implementación)
  infrastructure/       ← adaptadores Firebase, suscriptores MQTT
  dto/                  ← formas de entrada/salida para la capa HTTP
```

**La capa de dominio no tiene dependencias de framework.** Las entidades y value objects son TypeScript puro. La infraestructura implementa las interfaces de repositorio definidas en el dominio.

## Módulo de telemetría

El módulo más completo. Maneja el ciclo completo de ingesta, persistencia y difusión.

### Rutas de ingesta

1. **MQTT** (`mqtt-telemetry.subscriber.ts`) — suscribe a `uv-station/+/telemetry` en HiveMQ, parsea el payload JSON y llama a `SaveTelemetryUseCase`.
2. **HTTP** (`telemetry.controller.ts`) — `POST /stations/:stationId/readings`, mismo use case.

### Use cases

| Archivo | Responsabilidad |
|---------|----------------|
| `save-telemetry.use-case.ts` | Validar que la estación existe y está habilitada, persistir la lectura, emitir por WebSocket |
| `get-latest-reading.use-case.ts` | Devolver la lectura más reciente de una estación |
| `get-history.use-case.ts` | Devolver historial de lecturas paginado |

### Regla de validación clave

`SaveTelemetryUseCase` verifica que el `stationId` existe en el registro de estaciones y que la estación tiene `enabled: true` antes de guardar. Las estaciones desconocidas o deshabilitadas son rechazadas. Esto evita lecturas huérfanas de dispositivos no registrados.

## Módulo de estaciones

Administra el registro de estaciones. Una estación debe existir aquí antes de que se acepte cualquier telemetría.

### Use cases

| Archivo | Responsabilidad |
|---------|----------------|
| `create-station.use-case.ts` | Registrar una nueva estación |
| `get-station.use-case.ts` | Obtener una estación por ID |
| `get-stations.use-case.ts` | Listar todas las estaciones registradas |

### Endpoints REST

```http
GET    /stations
POST   /stations
GET    /stations/:stationId
GET    /stations/:stationId/latest
GET    /stations/:stationId/readings
POST   /stations/:stationId/readings
```

## Infraestructura compartida

### Firebase (`shared/firebase/`)

`FirebaseService` encapsula la inicialización del Admin SDK. Es el único lugar en el código que lee credenciales de Firebase desde variables de entorno. Todas las implementaciones de repositorio lo reciben por inyección de dependencias de NestJS.

Cuando `FIREBASE_PROJECT_ID` no está configurado, el servicio se inicializa sin credenciales y los repositorios usan almacenamiento en memoria — esto permite desarrollo local sin un proyecto Firebase.

### MQTT (`shared/mqtt/`)

`MqttService` se conecta a HiveMQ Cloud por TLS. Solo se activa cuando `MQTT_ENABLED=true` y `MQTT_URL` están presentes en el entorno. Si alguno falta, el módulo carga pero omite la conexión MQTT por completo.

Variables de entorno requeridas:

```env
MQTT_ENABLED=true
MQTT_URL=mqtts://tu-cluster.hivemq.cloud:8883
MQTT_USERNAME=tu-usuario
MQTT_PASSWORD=tu-contraseña
```

### Gateway WebSocket (`shared/realtime/`)

`RealtimeGateway` es un servidor Socket.IO. Después de que `SaveTelemetryUseCase` persiste una lectura, emite un evento `telemetry` a todos los clientes conectados con el payload de la lectura. El frontend Angular suscribe a este evento para actualizaciones en vivo del dashboard.

## Variables de entorno

Ver `backend/.env.example` para la lista completa. El backend arranca con todas las integraciones deshabilitadas si no hay `.env`.

| Variable | Requerida | Propósito |
|----------|-----------|-----------|
| `PORT` | no | Puerto del servidor HTTP (default 3000) |
| `MQTT_ENABLED` | no | Habilitar suscripción a HiveMQ |
| `MQTT_URL` | si MQTT habilitado | URL del broker TLS |
| `MQTT_USERNAME` | si MQTT habilitado | Auth del broker |
| `MQTT_PASSWORD` | si MQTT habilitado | Auth del broker |
| `FIREBASE_PROJECT_ID` | no | Habilita persistencia en Firestore |
| `FIREBASE_CLIENT_EMAIL` | si Firebase habilitado | Cuenta de servicio |
| `FIREBASE_PRIVATE_KEY` | si Firebase habilitado | Cuenta de servicio |
