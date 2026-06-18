# Firebase — Configuración y plan gratuito

## Qué usa este sistema de Firebase

El backend usa exclusivamente **Firebase Admin SDK** con **Firestore** como base de datos. No se usa Firebase Auth, Storage ni Hosting. El frontend nunca habla directamente con Firebase — todo pasa por NestJS.

---

## Parte 1 — Configuración en Google Console

### 1.1 Crear el proyecto

1. Ir a [https://console.firebase.google.com](https://console.firebase.google.com)
2. Hacer clic en **Agregar proyecto**
3. Nombre del proyecto: `uv-station` (o el que prefieras)
4. Deshabilitar Google Analytics si no lo necesitás (es opcional para este sistema)
5. Hacer clic en **Crear proyecto**

### 1.2 Activar Firestore

1. En el panel izquierdo ir a **Compilación → Firestore Database**
2. Hacer clic en **Crear base de datos**
3. Elegir modo de inicio:
   - Seleccionar **Modo de producción** (más seguro por defecto)
4. Elegir la ubicación del servidor:
   - Para Argentina/Sudamérica: `southamerica-east1` (São Paulo)
   - Esto afecta la latencia — elegir la región más cercana al backend
5. Hacer clic en **Listo**

### 1.3 Configurar reglas de seguridad de Firestore

Ir a **Firestore Database → Reglas** y reemplazar con esto:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Solo el backend (Admin SDK) puede leer y escribir.
    // El Admin SDK bypass estas reglas por defecto.
    // Estas reglas bloquean cualquier acceso no autenticado desde el cliente.
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

El Firebase Admin SDK del backend no está sujeto a estas reglas — tiene acceso total por ser admin. Las reglas bloquean cualquier intento de acceso directo desde un cliente (browser, app móvil).

### 1.4 Crear la cuenta de servicio

La cuenta de servicio es lo que le permite al backend autenticarse contra Firebase sin usuario ni contraseña.

1. En la barra superior del proyecto, hacer clic en el ícono de engranaje → **Configuración del proyecto**
2. Ir a la pestaña **Cuentas de servicio**
3. Asegurarse de que esté seleccionado **Firebase Admin SDK** → **Node.js**
4. Hacer clic en **Generar nueva clave privada**
5. Confirmar haciendo clic en **Generar clave**
6. Se descarga un archivo `.json` — **guardarlo en un lugar seguro**. Este archivo es el equivalente a una contraseña de base de datos.

El archivo descargado tiene esta estructura:

```json
{
  "type": "service_account",
  "project_id": "uv-station-xxxxx",
  "private_key_id": "abc123...",
  "private_key": "-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-xxxx@uv-station-xxxxx.iam.gserviceaccount.com",
  "client_id": "...",
  ...
}
```

Los tres campos que necesita el backend son:
- `project_id`
- `client_email`
- `private_key`

---

## Parte 2 — Configurar el backend

### 2.1 Variables de entorno

Abrir `backend/.env` y completar con los valores del archivo JSON descargado:

```env
FIREBASE_PROJECT_ID=uv-station-xxxxx
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxx@uv-station-xxxxx.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n"
```

**Importante con `FIREBASE_PRIVATE_KEY`**: el valor tiene saltos de línea representados como `\n`. Hay dos formas de cargarlo:

**Opción A — valor directo con `\n` literal** (más simple):
```env
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n"
```
El backend convierte los `\n` literales en saltos de línea reales automáticamente (`resolvePrivateKey()` en `firebase.service.ts`).

**Opción B — base64** (recomendado para CI/CD o entornos donde las comillas dan problemas):
```bash
# Convertir la clave a base64 en la terminal
echo "-----BEGIN RSA PRIVATE KEY-----
MIIE...
-----END RSA PRIVATE KEY-----" | base64
```
Luego en `.env`:
```env
FIREBASE_PRIVATE_KEY_BASE64=<resultado del comando anterior>
```
El backend detecta automáticamente si existe `FIREBASE_PRIVATE_KEY_BASE64` y lo decodifica.

### 2.2 Verificar la conexión

Arrancar el backend:

```bash
cd backend
npm run start:dev
```

Si la conexión es exitosa, los logs muestran:

```
[FirebaseService] Firebase Admin initialized for project uv-station-xxxxx
```

Si las credenciales no están configuradas o son inválidas:

```
[FirebaseService] Firebase Admin is not configured. Backend repositories will use in-memory fallback storage.
```

En modo fallback el sistema funciona normalmente pero los datos se pierden al reiniciar el backend.

---

## Parte 3 — Estructura de datos en Firestore

El backend crea automáticamente la estructura al guardar la primera estación o lectura. No hay que crear colecciones manualmente.

### Colección `stations`

```
stations/
  uv-station-001/           ← documento de la estación (ID = stationId)
    id: "uv-station-001"
    name: "Estación UV Principal"
    enabled: true
    sensorProfile: "uv-dht"
    location: { lat: -34.6, lng: -58.4 }
    createdAt: "2026-06-17T12:00:00Z"

    readings/               ← subcolección de lecturas
      {auto-id}/            ← documento por lectura (ID generado por Firestore)
        stationId: "uv-station-001"
        timestamp: "2026-06-17T12:00:00Z"
        location: { lat: -34.6, lng: -58.4 }
        sensors: [
          { type: "temperature", label: "Temperature", value: 25.4, unit: "°C" },
          { type: "humidity",    label: "Humidity",    value: 61,   unit: "%" },
          { type: "uv_index",   label: "UV Index",    value: 4.2,  unit: "UV" }
        ]
        riskLevel: "moderate"
        createdAt: "2026-06-17T12:00:00Z"
```

### Queries que hace el backend

| Operación | Query Firestore |
|-----------|----------------|
| Guardar lectura | `stations/{id}/readings.add(doc)` — 1 escritura |
| Última lectura | `stations/{id}/readings.orderBy('timestamp', 'desc').limit(1)` — 1 lectura |
| Historial | `stations/{id}/readings.orderBy('timestamp', 'desc').limit(N)` — N lecturas |
| Rango de fechas | `stations/{id}/readings.where('timestamp', '>=', from).where('timestamp', '<=', to)` — N lecturas |
| Buscar estación | `stations/{id}.get()` — 1 lectura |
| Listar estaciones | `stations.orderBy('createdAt').get()` — N lecturas |

### Índices requeridos

Firestore requiere índices compuestos para queries con múltiples condiciones. La query de rango de fechas necesita uno:

```
Colección: readings
Campos: timestamp (Ascending), __name__ (Ascending)
```

Firestore genera un enlace en los logs del backend cuando detecta que falta un índice:

```
[FirebaseTelemetryRepository] 9 FAILED_PRECONDITION: The query requires an index.
You can create it here: https://console.firebase.google.com/...
```

Hacer clic en ese enlace crea el índice automáticamente.

---

## Parte 4 — Cálculo del plan gratuito (Spark)

### Límites del plan Spark (gratuito, sin tarjeta)

| Recurso | Límite diario | Límite mensual |
|---------|--------------|----------------|
| Escrituras | 20.000/día | — |
| Lecturas | 50.000/día | — |
| Eliminaciones | 20.000/día | — |
| Almacenamiento | — | 1 GiB total |
| Transferencia de red | — | 10 GiB/mes |

### Tamaño de un documento de lectura

Un documento de telemetría con 3 sensores (temperatura, humedad, índice UV):

| Campo | Bytes aprox. |
|-------|-------------|
| Ruta del documento (`stations/.../readings/{id}`) | 60 |
| `stationId` (string 14 chars) | 23 |
| `timestamp` (ISO string 24 chars) | 33 |
| `location` (objeto con lat/lng) | 40 |
| `sensors` (array, 3 sensores × ~55 bytes) | 165 |
| `riskLevel` (string ~10 chars) | 19 |
| `createdAt` (ISO string) | 33 |
| Overhead de Firestore por documento | 32 |
| **Total estimado** | **~405 bytes** |

Con 5 sensores (temperatura, humedad, UV, luz, presión): **~510 bytes por lectura**.

Usaremos **~500 bytes** como referencia de cálculo.

### Escrituras por estación

La telemetría se publica cada 10 segundos (configurable en `TELEMETRY_INTERVAL_MS`):

| Intervalo | Escrituras/hora | Escrituras/día |
|-----------|----------------|----------------|
| 10 segundos | 360 | 8.640 |
| 30 segundos | 120 | 2.880 |
| 1 minuto | 60 | 1.440 |

### Lecturas generadas por operación del backend

Por cada telemetría guardada, el backend hace 1 lectura extra (validar que la estación existe):

- **Save telemetry**: 1 lectura (buscar estación) + 1 escritura
- **Dashboard abre**: 1 lectura (latest)
- **Historial**: hasta 100 lecturas por query
- **Clima**: 1 lectura (latest para coordenadas)

### Cuántas estaciones soporta el plan gratuito

Con telemetría cada **10 segundos**:

| Estaciones | Escrituras/día | % del límite | Lecturas/día (est.) | % del límite |
|------------|---------------|-------------|---------------------|-------------|
| 1 | 8.640 | 43% | ~10.000 | 20% |
| 2 | 17.280 | 86% | ~20.000 | 40% |
| 3 | 25.920 | **130% — supera límite** | ~30.000 | 60% |

Con telemetría cada **30 segundos**:

| Estaciones | Escrituras/día | % del límite | Lecturas/día (est.) | % del límite |
|------------|---------------|-------------|---------------------|-------------|
| 1 | 2.880 | 14% | ~4.000 | 8% |
| 3 | 8.640 | 43% | ~12.000 | 24% |
| 6 | 17.280 | 86% | ~24.000 | 48% |
| 7 | 20.160 | **101% — supera límite** | ~28.000 | 56% |

### Cuánto almacenamiento se usa

Con 1 estación publicando cada 10 segundos:

| Período | Lecturas acumuladas | Almacenamiento |
|---------|--------------------|--------------:|
| 1 día | 8.640 | ~4,3 MB |
| 1 semana | 60.480 | ~30 MB |
| 1 mes | 259.200 | ~130 MB |
| 7,9 meses | ~2.050.000 | ~1 GiB (límite) |

Con telemetría cada 30 segundos:
- 1 mes = ~43 MB
- El GiB dura aproximadamente **2 años** con 1 estación.

### Resumen de recomendaciones

| Escenario | Intervalo recomendado | Estaciones seguras en plan gratuito |
|-----------|----------------------|-------------------------------------|
| MVP / desarrollo | 30 segundos | hasta 6 |
| Producción ligera | 30 segundos | hasta 6 |
| Alta frecuencia | 10 segundos | hasta 2 |
| Muchas estaciones | 1 minuto | hasta 13 |

**El cuello de botella del plan gratuito es siempre el límite de escrituras (20.000/día), no el almacenamiento.**

---

## Parte 5 — Ver los datos en Firestore Console

1. Ir a [https://console.firebase.google.com](https://console.firebase.google.com)
2. Seleccionar el proyecto
3. En el panel izquierdo: **Compilación → Firestore Database**
4. Navegar: `stations` → `uv-station-001` → `readings`

Cada documento de readings tiene un ID generado automáticamente por Firestore. Para ver el más reciente, ordenar por `timestamp` descendente desde la consola.

---

## Parte 6 — Seguridad

**Nunca commitear el archivo JSON de la cuenta de servicio al repositorio.** Contiene la clave privada que da acceso total a Firestore.

Agregar al `.gitignore`:

```
backend/.env
*.json
!package.json
!tsconfig*.json
!nest-cli.json
!angular.json
```

Para entornos de producción o CI/CD, usar la variable `FIREBASE_PRIVATE_KEY_BASE64` en lugar de la clave directa — evita problemas con saltos de línea en distintas plataformas de deployment.
