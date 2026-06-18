# Integración con OpenWeather

## Qué está implementado

El backend expone un endpoint por estación que devuelve el contexto meteorológico actual de OpenWeather:

```
GET /stations/:stationId/weather
```

Los resultados se sirven desde una **caché en memoria** con clave por coordenadas. Una petición en vivo a OpenWeather solo se dispara ante un cache miss o cuando expira el TTL.

---

## API utilizada

La integración llama a **`/data/2.5/weather`** — el endpoint de clima actual gratuito. No requiere tarjeta de crédito.

> Esto NO es la API One Call 4.0 discutida durante la planificación. `/data/2.5/weather` no incluye el índice UV. Si se necesita el índice UV de OpenWeather en el futuro, el servicio debe actualizarse para llamar a One Call 4.0 (`/data/3.0/onecall`).

Límites del plan gratuito: **60 llamadas/minuto**, **1.000.000 llamadas/mes**.

---

## Datos devueltos

```json
{
  "summary": "Nublado",
  "description": "Nubes Dispersas",
  "iconUrl": "https://openweathermap.org/img/wn/03d@2x.png",
  "cloudiness": 40,
  "temperature": 18.3,
  "humidity": 65,
  "pressure": 1013,
  "windSpeed": 3.2,
  "visibility": 10000,
  "location": { "lat": -34.6, "lng": -58.4 },
  "city": "Buenos Aires",
  "country": "AR",
  "updatedAt": "2026-06-17T15:00:00.000Z"
}
```

| Campo | Fuente | Unidad |
|-------|--------|--------|
| `summary` | `weather[0].main` traducido al español | — |
| `description` | `weather[0].description` capitalizado | — |
| `iconUrl` | CDN de íconos de OpenWeather (`@2x.png`) | — |
| `cloudiness` | `clouds.all` | % |
| `temperature` | `main.temp` | °C (métrico) |
| `humidity` | `main.humidity` | % |
| `pressure` | `main.pressure` | hPa |
| `windSpeed` | `wind.speed` | m/s |
| `visibility` | `visibility` | metros |
| `updatedAt` | `dt` (timestamp Unix → ISO string) | — |

Las descripciones y resúmenes llegan en español (`lang: 'es'` se setea en cada petición).

---

## Cómo se resuelven las coordenadas de la estación

`GetStationWeatherUseCase` no usa una ubicación fija. Obtiene la **última lectura de telemetría** de la estación y extrae las coordenadas en este orden:

1. Entradas de `sensors[]` con `type: "gps_latitude"` y `type: "gps_longitude"` — GPS en vivo de la ESP32
2. `location.lat` / `location.lng` del payload de telemetría — coordenadas estáticas configuradas en el firmware

```ts
const latSensor = latest.sensors.find(s => s.type === 'gps_latitude');
const lngSensor = latest.sensors.find(s => s.type === 'gps_longitude');

const lat = latSensor?.value ?? latest.location?.lat;
const lng = lngSensor?.value ?? latest.location?.lng;
```

Si ninguna está disponible, el endpoint lanza `404 — La estación no tiene coordenadas GPS aún`.

Esto significa que el endpoint requiere que al menos una lectura de telemetría haya sido guardada antes de funcionar.

---

## Estructura del módulo

```
modules/weather/
  application/
    use-cases/
      get-station-weather.use-case.ts   ← resuelve coordenadas, llama al servicio
  infrastructure/
    openweather.service.ts              ← llamada HTTP a la API de OpenWeather
  presentation/
    weather.controller.ts               ← GET /stations/:stationId/weather
  weather.module.ts
```

`WeatherModule` importa `TelemetryModule` (para leer la última telemetría y obtener coordenadas) y `HttpModule` (wrapper Axios de NestJS para llamadas HTTP).

---

## Caché

La caché vive dentro de `OpenWeatherService` como un `Map<string, CacheEntry>`.

**Clave de caché**: `lat.toFixed(4),lng.toFixed(4)` — coordenadas redondeadas a 4 decimales (~11 metros de precisión). Dos estaciones dentro de 11 metros comparten la misma entrada de caché.

**TTL**: configurable via `OPENWEATHER_CACHE_TTL_MINUTES`, por defecto 10 minutos.

```ts
// En cada petición:
const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
const cached = this.cache.get(cacheKey);
if (cached && cached.expiresAt > Date.now()) {
  return cached.data;   // cache hit — sin llamada a la API
}

// En cache miss: obtener de OpenWeather y luego guardar
this.cache.set(cacheKey, { data: result, expiresAt: Date.now() + this.cacheTtlMs });
```

**Qué protege la caché**: que el dashboard Angular llame al endpoint repetidamente (al navegar, refrescar o cambiar rutas) sin quemar cuota de API.

**Limitaciones de la caché en memoria**:
- Se borra en cada reinicio del backend
- No se comparte entre múltiples instancias del backend (si escala horizontalmente)

---

## Variables de entorno

Agregar a `backend/.env`:

```env
OPENWEATHER_API_KEY=tu_api_key_aqui
OPENWEATHER_CACHE_TTL_MINUTES=10
```

| Variable | Requerida | Default | Descripción |
|----------|-----------|---------|-------------|
| `OPENWEATHER_API_KEY` | sí | — | API key de openweathermap.org |
| `OPENWEATHER_CACHE_TTL_MINUTES` | no | `10` | Cuánto tiempo cachear por coordenada |

Si `OPENWEATHER_API_KEY` no está configurada, `OpenWeatherService` lanza un error en cada llamada. El módulo carga normalmente — solo falla la petición HTTP real.

---

## Frecuencia de llamadas y límites de la API

Con el TTL por defecto de 10 minutos, cada coordenada única genera como máximo **6 llamadas/hora = 144 llamadas/día**, independientemente de cuántas veces el frontend consulte el endpoint.

| TTL | Máx. llamadas/día (1 estación) | Recomendación |
|-----|-------------------------------|---------------|
| 5 min | 288 | Aceptable |
| 10 min | 144 | Por defecto — buen balance |
| 15 min | 96 | Conservador |
| 30 min | 48 | Si la frescura del dato no es crítica |

Límite del plan gratuito: 1.000.000 de llamadas/mes. Incluso con 10 estaciones llamando cada 5 minutos, el total mensual se mantiene muy por debajo del límite.

---

## Limitaciones de la implementación actual

| Limitación | Impacto |
|------------|---------|
| Usa `/data/2.5/weather`, no One Call 4.0 | Sin índice UV de OpenWeather |
| Sin campo de lluvia en la respuesta | `rain.1h` de OpenWeather no está mapeado |
| Caché en memoria | Se pierde al reiniciar; no compartible entre instancias |
| Sin polling programado | El clima solo se refresca cuando se consulta el endpoint |

---

## Migrar a One Call 4.0 (futuro)

Si se necesita el índice UV de OpenWeather para comparar con el sensor ML8511:

1. Actualizar `OpenWeatherService.baseUrl` a `https://api.openweathermap.org/data/3.0/onecall`
2. Actualizar los parámetros: reemplazar los query params `lat/lon` (igual) pero parsear `current.uvi` de la respuesta
3. Actualizar la interfaz `WeatherData` para incluir `uvIndex?: number`
4. Nota: One Call 4.0 requiere activar un plan de pago por llamada con tarjeta de crédito (primeras 1.000 llamadas/día gratuitas)
