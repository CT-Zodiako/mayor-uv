# Frontend — Funcionamiento completo

## Stack

| Tecnología | Uso |
|------------|-----|
| Angular (standalone) | Framework principal |
| Angular Material | Componentes UI (tarjetas, botones) |
| Tailwind CSS | Layout, colores, tipografía |
| RxJS | Streams de datos HTTP y WebSocket |
| Socket.IO client | Conexión en tiempo real con el backend |

---

## Estructura de rutas

```
/                                    → redirige a /stations
/stations                            → lista de estaciones registradas
/stations/:stationId/dashboard       → dashboard en tiempo real
/stations/:stationId/history         → historial de las últimas 12 horas
/alerts                              → alertas (en desarrollo)
```

Cada pantalla de estación lleva el `stationId` en la URL. Esto permite bookmarkear y compartir el link a una estación específica.

---

## Layout general — Shell

El `ShellComponent` envuelve todas las pantallas. Tiene dos elementos fijos:

### Header (parte superior)

```
┌──────────────────────────────────────┐
│  ☰  UV MAYOR                     ◎  │  ← fijo, siempre visible
└──────────────────────────────────────┘
```

- **☰ UV MAYOR**: título de la aplicación (decorativo, no es menú)
- **◎** (derecha): link directo a `/stations` — volver a la lista de estaciones desde cualquier pantalla

### Navegación inferior

```
┌──────────────────────────────────────┐
│  ◎           📈          🔔         │  ← fijo en el fondo
│  Lecturas    Historial   Alertas     │
│  Online                              │
└──────────────────────────────────────┘
```

Los tres ítems apuntan a rutas que mantienen el `stationId` activo:

| Ícono | Label | Ruta |
|-------|-------|------|
| ◎ | Lecturas Online | `/stations/:stationId/dashboard` |
| 📈 | Historial | `/stations/:stationId/history` |
| 🔔 | Alertas | `/alerts` |

El `stationId` en los links de navegación se extrae de la URL actual. Si la URL es `/stations/uv-station-001/dashboard`, los links de la barra inferior apuntan a `uv-station-001`. Si no hay estación en la URL, usa `01` como fallback.

El ítem activo se resalta en color `#5de6ff` (cyan) mediante `routerLinkActive`.

---

## Pantalla 1 — Lista de estaciones (`/stations`)

### Qué hace

Carga todas las estaciones registradas en el backend y las muestra como tarjetas. Es el punto de entrada de la app.

### Fuente de datos

```
GET /stations  →  StationsApiService.list()  →  stations$
```

La llamada HTTP se hace al inicializar el componente. No hay polling — la lista solo se refresca con un reload de página.

### Qué muestra por estación

Cada estación aparece como una tarjeta (`mat-card`) con:
- **Nombre**: `station.name`
- **Subtítulo**: `station.id · station.sensorProfile`
- **Botón Dashboard**: link a `/stations/:id/dashboard`
- **Botón History**: link a `/stations/:id/history`

### Estado vacío

Si no hay estaciones registradas, muestra:

```
No stations yet. Create one through the backend API.
```

Esto ocurre cuando el backend no tiene ninguna estación registrada en Firestore. Hay que crear una via `POST /stations` antes de que aparezca algo aquí.

---

## Pantalla 2 — Dashboard (`/stations/:stationId/dashboard`)

Ver documentación detallada en [`docs/dashboard.md`](./dashboard.md).

Resumen del flujo de datos:

```
Al abrir:
  GET /stations/:stationId/latest  ──► muestra la última lectura guardada

En tiempo real:
  WebSocket evento "stations/:stationId/telemetry"  ──► reemplaza la lectura mostrada

Una vez al abrir:
  GET /stations/:stationId/weather  ──► muestra tarjeta de clima local
```

Los dos streams (HTTP inicial + WebSocket) se fusionan con `merge()` de RxJS. El primero en emitir gana la pantalla; después cada emisión del WebSocket actualiza todo sin reload.

---

## Pantalla 3 — Historial (`/stations/:stationId/history`)

### Qué hace

Carga las últimas 12 horas de lecturas de la estación y las presenta como una línea de tiempo agrupada por hora.

### Fuente de datos

```
GET /stations/:stationId/readings/range?hours=12  →  historyRange(stationId, 12)
```

Una sola llamada HTTP al abrir la pantalla. No hay actualización automática — hay que volver a navegar para refrescar.

### Procesamiento en el frontend

El componente recibe un array plano de `TelemetryReading[]` y lo agrupa por hora con `buildTimeline()`:

1. Agrupa cada lectura por clave `YYYY-MM-DDTHH` (año-mes-día-hora)
2. Por cada hora calcula:
   - `avgUv`: promedio del `uv_index` de todas las lecturas de esa hora
   - `avgTemp`: promedio de `temperature`
   - `avgHumidity`: promedio de `humidity`
   - `maxUv`: valor máximo de `uv_index` en esa hora
   - `minUv`: valor mínimo de `uv_index` en esa hora
3. Ordena las horas de más antigua a más reciente

Si un sensor no está presente en una lectura, se omite de los promedios (no cuenta como 0).

### Cómo se ve

Una línea de tiempo vertical. Cada hora es un nodo:

```
●  10:00 AM                    [UV máx 6.2 — Alto]
│  ┌─────────────────────────────────────────┐
│  │  UV promedio   Temp     Humedad         │
│  │  4.8           24.1°    58%             │
│  │  Primera: 10:03 · Última: 10:57         │
│  └─────────────────────────────────────────┘
│
●  11:00 AM                    [UV máx 7.1 — Alto]
│  ...
```

El círculo de cada nodo muestra la **cantidad de lecturas** de esa hora. El badge de color indica el nivel de riesgo del **UV máximo** de esa hora (mismo sistema de colores que el dashboard).

### Estado vacío

Si no hay lecturas en las últimas 12 horas:

```
Sin datos históricos
No hay lecturas en las últimas 12 horas.
```

---

## Pantalla 4 — Alertas (`/alerts`)

Pantalla en desarrollo. Actualmente muestra:

```
UV risk and station-health alerts will appear here.
```

No tiene lógica implementada todavía. Es un placeholder para la futura feature de alertas por umbral de UV y problemas de dispositivo.

---

## Servicios de datos

### TelemetrySocketService — WebSocket

```ts
// Conexión: autoConnect: false — no conecta hasta que se llame stationTelemetry()
private readonly socket = io('http://localhost:3000', { autoConnect: false });

// Se llama desde DashboardPageComponent
stationTelemetry(stationId: string): Observable<TelemetryReading> {
  this.connect();  // conecta si no está conectado
  return new Observable((subscriber) => {
    const event = `stations/${stationId}/telemetry`;
    this.socket.on(event, (reading) => subscriber.next(reading));
    return () => this.socket.off(event);  // cleanup al desuscribir
  });
}
```

**Puntos clave:**
- La conexión Socket.IO es **única y compartida** — no se abre una nueva por cada componente
- Solo conecta cuando algún componente llama a `stationTelemetry()` — no antes
- El cleanup (`socket.off`) se ejecuta automáticamente cuando el componente se destruye (Angular `takeUntilDestroyed`)
- Cada estación escucha su propio evento: `stations/uv-station-001/telemetry`

### TelemetryApiService — HTTP

```ts
latest(stationId)            → GET /stations/:id/latest
history(stationId, limit)    → GET /stations/:id/readings?limit=N
historyRange(stationId, hrs) → GET /stations/:id/readings/range?hours=N
```

### StationsApiService — HTTP

```ts
list()  → GET /stations
```

### WeatherApiService — HTTP

```ts
get(stationId)  → GET /stations/:id/weather
```

---

## Configuración de URLs

Las URLs del backend están definidas en `core/config/api.config.ts`:

```ts
export const API_BASE_URL = 'http://localhost:3000';
export const REALTIME_URL = 'http://localhost:3000';
```

Para apuntar a un backend en producción o en otra dirección, cambiar estos dos valores. No hay environment files de Angular configurados — hay que editar este archivo directamente.

---

## Cómo levantar el frontend

```bash
cd frontend
npm install
npm start         # http://localhost:4200
npm run build     # build de producción en dist/
```

El frontend requiere que el backend esté corriendo en `http://localhost:3000` para que las llamadas HTTP y el WebSocket funcionen. Si el backend no está disponible, la pantalla de Dashboard muestra el estado de espera y la lista de estaciones queda vacía.

---

## Flujo completo de navegación

```
Abrir app
  └── /stations
        └── Ver lista de estaciones (HTTP)
              └── Tap "Dashboard" en una estación
                    └── /stations/uv-station-001/dashboard
                          ├── Carga última lectura (HTTP)
                          ├── Conecta WebSocket y escucha updates
                          └── Carga clima local (HTTP, una vez)
                    └── Tap "📈 Historial" en la barra inferior
                          └── /stations/uv-station-001/history
                                └── Carga últimas 12 horas (HTTP)
                                └── Agrupa por hora y muestra timeline
```
