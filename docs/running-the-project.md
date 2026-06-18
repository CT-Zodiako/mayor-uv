# Ejecutar el proyecto — Desarrollo y producción

## Prerequisitos

| Herramienta | Versión mínima | Para qué |
|-------------|---------------|---------|
| Node.js | 20+ | Backend y frontend |
| npm | 10+ | Gestión de dependencias |
| PlatformIO CLI | cualquiera | Firmware ESP32 |

Verificar versiones instaladas:

```bash
node --version
npm --version
pio --version
```

---

## Desarrollo local

En desarrollo el sistema arranca sin Firebase ni MQTT configurados. El backend usa repositorios en memoria como fallback y acepta telemetría solo por HTTP. Es suficiente para desarrollar y probar el frontend y las APIs.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Editar `.env` con los valores mínimos para desarrollo:

```env
PORT=3000

# Firebase — dejar vacío para usar fallback en memoria
# FIREBASE_PROJECT_ID=
# FIREBASE_CLIENT_EMAIL=
# FIREBASE_PRIVATE_KEY=

# MQTT — dejar vacío para deshabilitar
# MQTT_ENABLED=true
# MQTT_URL=

# OpenWeather — opcional
# OPENWEATHER_API_KEY=
```

Arrancar en modo desarrollo (hot reload activo):

```bash
npm run start:dev
```

Salida esperada:

```
[NestApplication] Nest application successfully started
[FirebaseService] Firebase Admin is not configured. Backend repositories will use in-memory fallback storage.
Application is running on: http://localhost:3000
```

El backend está listo cuando aparece `running on: http://localhost:3000`.

**Verificar que responde:**

```bash
curl http://localhost:3000/stations
# → []
```

### 2. Frontend

```bash
cd frontend
npm install
npm start
```

Angular CLI levanta un servidor de desarrollo en `http://localhost:4200` con live reload.

**La URL del backend está hardcodeada en `src/app/core/config/api.config.ts`:**

```ts
export const API_BASE_URL = 'http://localhost:3000';
export const REALTIME_URL = 'http://localhost:3000';
```

Para desarrollo local no hay que cambiar nada. Para apuntar a otro backend, editar este archivo antes de levantar el servidor.

### 3. Registrar una estación de prueba

Con el backend corriendo, registrar una estación manualmente para que el frontend tenga algo que mostrar:

```bash
curl -X POST http://localhost:3000/stations \
  -H "Content-Type: application/json" \
  -d '{
    "id": "uv-station-001",
    "name": "Estación de prueba",
    "sensorProfile": "uv-dht",
    "enabled": true,
    "location": { "lat": -34.6, "lng": -58.4 }
  }'
```

### 4. Enviar telemetría de prueba

Sin una ESP32 conectada, se puede simular telemetría con curl:

```bash
curl -X POST http://localhost:3000/stations/uv-station-001/readings \
  -H "Content-Type: application/json" \
  -d '{
    "stationId": "uv-station-001",
    "sensors": [
      { "type": "temperature", "label": "Temperature", "value": 25.4, "unit": "°C" },
      { "type": "humidity",    "label": "Humidity",    "value": 61,   "unit": "%" },
      { "type": "uv_index",   "label": "UV Index",    "value": 4.2,  "unit": "UV" }
    ],
    "location": { "lat": -34.6, "lng": -58.4 }
  }'
```

El dashboard en `http://localhost:4200` debería mostrar los valores enviados.

### 5. Firmware (opcional en desarrollo)

Para compilar sin flashear (verificar que el código C++ compila):

```bash
cd firmware
pio run
```

Para flashear a una ESP32 conectada:

```bash
pio run --target upload --upload-port /dev/cu.usbserial-XXXX
pio device monitor --port /dev/cu.usbserial-XXXX --baud 115200
```

---

## Habilitar integraciones en desarrollo

### Habilitar Firebase

1. Completar en `.env`:
```env
FIREBASE_PROJECT_ID=tu-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@tu-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
```
2. Reiniciar el backend
3. Los logs deben mostrar: `Firebase Admin initialized for project tu-project-id`

Ver guía completa en [`docs/firebase-setup.md`](./firebase-setup.md).

### Habilitar MQTT

1. Completar en `.env`:
```env
MQTT_ENABLED=true
MQTT_URL=mqtts://tu-cluster.hivemq.cloud:8883
MQTT_USERNAME=tu-usuario
MQTT_PASSWORD=tu-contraseña
```
2. Reiniciar el backend
3. Los logs deben mostrar: `Connected to MQTT broker mqtts://***:***@tu-cluster...`

---

## Scripts disponibles

### Backend

| Script | Comando | Cuándo usarlo |
|--------|---------|---------------|
| Desarrollo | `npm run start:dev` | Desarrollo local con hot reload |
| Build | `npm run build` | Compilar TypeScript a `dist/` |
| Producción | `node dist/main.js` | Ejecutar build compilado |
| Lint | `npm run lint` | Verificar código |

> El backend no tiene un script `start:prod` definido. El comando de producción es `node dist/main.js` después de `npm run build`.

### Frontend

| Script | Comando | Cuándo usarlo |
|--------|---------|---------------|
| Desarrollo | `npm start` | Servidor local con live reload en :4200 |
| Build | `npm run build` | Build de producción en `dist/` |
| Build watch | `npm run watch` | Rebuild automático sin servidor |
| Tests | `npm test` | Ejecutar tests unitarios |

---

## Producción

### Backend en producción

**1. Variables de entorno obligatorias:**

```env
PORT=3000

MQTT_ENABLED=true
MQTT_URL=mqtts://tu-cluster.hivemq.cloud:8883
MQTT_USERNAME=tu-usuario
MQTT_PASSWORD=tu-contraseña

FIREBASE_PROJECT_ID=tu-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@tu-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY_BASE64=<clave en base64>
```

Usar `FIREBASE_PRIVATE_KEY_BASE64` en producción en lugar de `FIREBASE_PRIVATE_KEY`. Evita problemas con saltos de línea en distintas plataformas (Docker, Heroku, Railway, Render).

Para generar el base64 de la clave:
```bash
cat tu-service-account.json | python3 -c "
import sys, json, base64
data = json.load(sys.stdin)
key = data['private_key'].encode()
print(base64.b64encode(key).decode())
"
```

**2. Build y arranque:**

```bash
cd backend
npm install --production
npm run build
node dist/main.js
```

**3. CORS en producción:**

El backend tiene `origin: true` (acepta cualquier origen). En producción restringir a la URL real del frontend:

Editar `main.ts`:
```ts
app.enableCors({ origin: 'https://tu-dominio.com' });
```

Compilar de nuevo después del cambio.

**4. Recomendación de proceso manager:**

Usar PM2 para mantener el backend corriendo y reiniciarlo ante crashes:

```bash
npm install -g pm2
pm2 start dist/main.js --name uv-station-backend
pm2 save
pm2 startup
```

---

### Frontend en producción

**1. Cambiar la URL del backend:**

Antes de compilar, editar `src/app/core/config/api.config.ts`:

```ts
export const API_BASE_URL = 'https://api.tu-dominio.com';
export const REALTIME_URL = 'https://api.tu-dominio.com';
```

Este es el único archivo que hay que cambiar. No hay environment files de Angular configurados en el proyecto.

**2. Build de producción:**

```bash
cd frontend
npm install
npm run build
```

Los archivos compilados quedan en `frontend/dist/`. Son archivos estáticos (HTML, CSS, JS) listos para servir.

**3. Servir los archivos estáticos:**

Cualquier servidor web sirve el frontend. Ejemplo con nginx:

```nginx
server {
    listen 80;
    server_name tu-dominio.com;
    root /ruta/a/frontend/dist/browser;
    index index.html;

    # Necesario para Angular Router (SPA)
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

La directiva `try_files ... /index.html` es obligatoria. Sin ella, recargar la página en rutas como `/stations/uv-station-001/dashboard` devuelve 404.

---

## Qué tener en cuenta por entorno

### Desarrollo

| Tema | Consideración |
|------|---------------|
| Firebase | Opcional — el fallback en memoria es suficiente para desarrollar |
| MQTT | Opcional — usar HTTP ingest con curl para simular telemetría |
| Datos | Se pierden al reiniciar el backend (solo en memoria) |
| CORS | Abierto a cualquier origen — no es problema en local |
| Hot reload | `npm run start:dev` reinicia el backend ante cada cambio de archivo |
| WebSocket | Socket.IO reconecta automáticamente si el backend se reinicia |

### Producción

| Tema | Consideración |
|------|---------------|
| Firebase | Obligatorio — sin Firebase los datos se pierden al reiniciar |
| MQTT | Obligatorio para recibir telemetría en tiempo real de la ESP32 |
| `FIREBASE_PRIVATE_KEY_BASE64` | Usar base64 en lugar de la clave directa |
| CORS | Restringir a la URL del frontend en `main.ts` |
| `api.config.ts` | Actualizar con la URL real del backend antes del build |
| TLS del firmware | `setInsecure()` en el firmware omite la validación del CA — aceptable en MVP, reemplazar en producción |
| Process manager | Usar PM2 u otro para que el backend no muera ante un crash |
| Variables de entorno | Nunca commitear `.env` ni el JSON de la cuenta de servicio de Firebase |
| Límites Firestore | Con telemetría cada 10s y más de 2 estaciones se supera el free tier — ver `docs/firebase-setup.md` |

---

## Checklist para levantar en desarrollo

```
[ ] node --version >= 20
[ ] cd backend && npm install
[ ] cp .env.example .env  (al menos PORT configurado)
[ ] npm run start:dev  →  "running on http://localhost:3000"
[ ] cd frontend && npm install
[ ] npm start  →  "http://localhost:4200"
[ ] curl POST /stations  →  registrar al menos una estación
[ ] Abrir http://localhost:4200  →  ver la estación en la lista
```

## Checklist para deploy en producción

```
[ ] FIREBASE_PROJECT_ID, CLIENT_EMAIL y PRIVATE_KEY_BASE64 configurados
[ ] MQTT_ENABLED=true, MQTT_URL, USERNAME, PASSWORD configurados
[ ] OPENWEATHER_API_KEY configurado (opcional pero recomendado)
[ ] CORS actualizado en main.ts con la URL real del frontend
[ ] api.config.ts actualizado con la URL real del backend
[ ] npm run build en backend
[ ] npm run build en frontend
[ ] nginx configurado con try_files para SPA
[ ] PM2 o equivalente corriendo el backend
[ ] Al menos una estación registrada vía POST /stations
```
