# Arquitectura del frontend

**Framework**: Angular (componentes standalone)  
**Librería UI**: Angular Material  
**Estilos**: Tailwind CSS  
**Gráficos**: Apache ECharts  
**Estado/datos**: RxJS + Angular Signals

## Estructura de directorios

```
frontend/src/app/
  core/
    config/         ← constantes de entorno y URL de API
    interceptors/   ← interceptores HTTP (auth, manejo de errores)
    guards/         ← guardas de rutas
    services/       ← servicios singleton de la aplicación
  shared/
    components/     ← componentes presentacionales reutilizables
    pipes/          ← pipes de formateo
    utils/          ← funciones utilitarias puras
  layout/
    shell/          ← shell raíz de la app con router outlet
    navbar/         ← barra de navegación superior
    sidebar/        ← sidebar con selector de estación
  data-access/
    api/            ← servicios cliente HTTP (estaciones, telemetría)
    realtime/       ← servicio cliente Socket.IO (WebSocket)
    models/         ← interfaces TypeScript que reflejan los DTOs del backend
  features/
    dashboard/      ← tarjetas de sensores en tiempo real de la estación seleccionada
    history/        ← gráfico histórico con filtro de rango de fechas
    stations/       ← lista de estaciones y registro
    alerts/         ← alertas de riesgo UV y problemas de dispositivos
```

## Reglas arquitectónicas clave

- **Las features son aisladas**: cada carpeta de feature tiene sus propias rutas, componentes y estado local. Las features se comunican a través de servicios de `data-access`, nunca directamente entre sí.
- **Solo componentes presentacionales en `shared/`**: los componentes en `shared/components/` reciben datos via `@Input()` y emiten eventos via `@Output()`. Sin inyección de servicios.
- **El acceso a datos es centralizado**: todas las llamadas HTTP pasan por servicios en `data-access/api/`. Ningún componente llama a `HttpClient` directamente.
- **WebSocket es un único servicio**: `data-access/realtime/` administra la conexión Socket.IO. Los componentes suscriben a sus streams observables; nunca gestionan el ciclo de vida del socket.

## Flujo de datos en tiempo real

```
Socket.IO (backend puerto 3000)
  └── TelemetrySocketService (data-access/realtime/)
        └── Observable<SensorReading>
              └── DashboardComponent
                    └── SensorCardComponent (presentacional)
```

`TelemetrySocketService` conecta una sola vez y expone un observable tipado. El dashboard suscribe al init y desuscribe al destroy usando `takeUntilDestroyed()` de Angular.

## Componentes del dashboard

| Componente | Tipo | Propósito |
|------------|------|-----------|
| `sensor-card` | presentacional | Muestra el valor de un sensor con label y unidad |
| `uv-risk-badge` | presentacional | Chip de nivel de riesgo con color (bajo → extremo) |
| `station-status-chip` | presentacional | Indicador online / offline |
| `realtime-chart` | inteligente | Gráfico de líneas ECharts alimentado por el stream WebSocket |
| `history-chart` | inteligente | Gráfico ECharts cargado desde la API REST al cambiar el rango de fechas |
| `station-selector` | inteligente | Dropdown para cambiar entre estaciones registradas |
| `empty-state` | presentacional | Se muestra cuando no hay estación seleccionada o no hay datos |
| `loading-state` | presentacional | Skeleton loader durante peticiones HTTP |

## Layout responsive

El dashboard usa un grid de Tailwind CSS que se adapta según el breakpoint:

```html
<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
  <app-sensor-card *ngFor="let sensor of reading.sensors" [sensor]="sensor" />
</div>
```

| Breakpoint | Columnas |
|------------|----------|
| Móvil (`< md`) | 1 |
| Tablet (`md`) | 2 |
| Escritorio (`xl`) | 4 |

## Pantallas principales

| Ruta | Feature | Propósito |
|------|---------|-----------|
| `/stations` | stations | Listar todas las estaciones y su estado |
| `/dashboard` | dashboard | Lecturas en tiempo real de la estación seleccionada |
| `/history` | history | Gráficos históricos con filtro de fechas |
| `/alerts` | alerts | Eventos de riesgo UV y problemas de dispositivos |

## Setup de desarrollo

```bash
cd frontend
npm install
npm start        # sirve en http://localhost:4200
npm run build    # build de producción
```

El frontend espera el backend NestJS en `http://localhost:3000` por defecto. Cambiar esto en los archivos de entorno en `core/config/`.
