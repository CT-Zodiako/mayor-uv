# Notas de implementación del scaffold UV Station

Este scaffold convierte el `PDR.md` en un monorepo inicial revisable sin instalar dependencias ni agregar secretos.

## Áreas creadas

| Área | Qué existe ahora |
|------|-----------------|
| `firmware/` | Proyecto PlatformIO para ESP32 con placeholders para DHT, ML8511, payload de telemetría, WiFi, MQTT y HTTP opcional. |
| `backend/` | Scaffold en capas compatible con NestJS, con suscripción MQTT funcional, adaptadores Firebase Admin/Firestore, emisión de telemetría por WebSocket y fallback en memoria cuando Firebase no está configurado. |
| `frontend/` | Scaffold de app Angular standalone con separación feature/data-access/shared/layout y configuración de Material/Tailwind/ECharts. |
| `docs/` | Esta nota de implementación para setup y revisión. |

## Próximos comandos

```bash
# Firmware
cd firmware
pio run

# Backend
cd backend
npm install
cp .env.example .env
npm run start:dev

# Frontend
cd frontend
npm install
npm start
```

## Configuración manual pendiente

- Reemplazar los valores de WiFi/HiveMQ/backend de la ESP32 localmente.
- Configurar credenciales reales de Firebase Admin en el `.env` del backend cuando se necesite persistencia en Firestore.
- Configurar credenciales de HiveMQ Cloud en el `.env` del backend al usar un broker privado con TLS.
- El backend arranca sin credenciales de Firebase usando repositorios en memoria como fallback.
- Conectar las actualizaciones en vivo del dashboard a `TelemetrySocketService` después de que los eventos WebSocket del backend estén funcionando.
