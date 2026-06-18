# Dashboard — Distribución e interpretación

## Cómo llegan los datos

El dashboard combina dos fuentes en paralelo:

```
HTTP (carga inicial)
  └── GET /stations/:stationId/latest  ──┐
                                         ├──► reading$ → pantalla
WebSocket (tiempo real)                  │
  └── evento "telemetry" de Socket.IO ───┘

HTTP (una vez al abrir)
  └── GET /stations/:stationId/weather ──► weather$ → tarjeta de clima
```

`reading$` hace un merge de ambos streams. Al abrir el dashboard se carga la última lectura por HTTP. A partir de ese momento cada emisión del WebSocket reemplaza el valor en pantalla sin recargar la página. Si no hay ninguna lectura disponible, se muestra el estado de espera.

`weather$` se llama una única vez al navegar a la estación. El resultado se sirve desde la caché del backend (TTL 10 minutos por defecto).

---

## Estado de espera

Cuando la estación no tiene telemetría guardada todavía, el dashboard muestra:

```
Esperando telemetría...
Cuando la ESP32 publique datos MQTT, el dashboard se actualizará en vivo.
```

Este estado desaparece automáticamente en cuanto llega la primera lectura por WebSocket.

---

## Distribución visual

```
┌─────────────────────────────────────────────────────┐
│  ENCABEZADO                                         │
│  "Información meteorológica"                        │
│  Estación uv-station-001 · 17/06/2026 15:42        │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│  TARJETA HÉROE — ÍNDICE UV                          │
│                                                     │
│  Índice UV actual                                   │
│  ┌────────────────────────────┐  ┌───────────────┐  │
│  │  4.2    [Moderado]        │  │      🧴       │  │
│  │                           │  │   (círculo)   │  │
│  │  La radiación UV comienza │  └───────────────┘  │
│  │  a ser dañina si te...    │                     │
│  └────────────────────────────┘                    │
│                                                     │
│  ████░░░░░░░░░░░░░░░░░░░░░░░░   ← escala UV       │
│  0      3      6      8    11+                     │
│         ↑ marcador                                  │
│                                                     │
│  ┌─────────────────────────────────────────────┐   │
│  │ Recomendación OMS                           │   │
│  │ Usa lentes de sol, sombrero y SPF 30+...    │   │
│  └─────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│  ¿QUÉ SIGNIFICA CADA NIVEL?                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐            │
│  │ ● Bajo   │ │● Moderado│ │ ● Alto   │            │
│  │ UV ≤ 2   │ │ UV ≤ 5   │ │ UV ≤ 7   │            │
│  │ consejo  │ │ consejo  │ │ consejo  │            │
│  └──────────┘ └──────────┘ └──────────┘            │
│  ┌──────────┐ ┌──────────┐                         │
│  │●Muy alto │ │● Extremo │                         │
│  │ UV ≤ 10  │ │ UV 11+   │                         │
│  └──────────┘ └──────────┘                         │
└─────────────────────────────────────────────────────┘

┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐
│Temperatura│ │ Humedad  │ │   Luz    │ │   Clima    │
│  25.4 °C │ │   61 %   │ │2048 adc  │ │  local     │
└──────────┘ └──────────┘ └──────────┘ └────────────┘

┌─────────────────────────────────────────────────────┐
│  UBICACIÓN GPS                                      │
│  LAT  -34.6000°          LON  -58.4000°            │
└─────────────────────────────────────────────────────┘
```

---

## Secciones en detalle

### Encabezado

Muestra la identidad de la estación y el timestamp de la última lectura recibida. El timestamp se actualiza con cada emisión del WebSocket.

---

### Tarjeta héroe — Índice UV

Es el elemento principal del dashboard. Concentra toda la información del índice UV en un solo lugar.

**Número grande**: el índice UV calculado por el sensor ML8511. Se muestra con 2 decimales si el valor es menor a 100, o con 1 decimal si es mayor.

**Badge de nivel**: etiqueta de color junto al número. Indica el nivel de riesgo en texto.

| Valor UV | Nivel | Color |
|----------|-------|-------|
| 0 – 2 | Bajo | Verde (emerald) |
| 3 – 5 | Moderado | Amarillo |
| 6 – 7 | Alto | Naranja |
| 8 – 10 | Muy alto | Rojo |
| 11+ | Extremo | Violeta |

**Descripción del nivel**: explica en lenguaje simple qué implica ese nivel de radiación para la salud.

**Emoji circular**: indicador visual rápido del nivel actual.

| Nivel | Emoji |
|-------|-------|
| Bajo (0–2) | 😎 |
| Moderado (3–5) | 🧴 |
| Alto (6–7) | ⛱️ |
| Muy alto (8–10) | ⚠️ |
| Extremo (11+) | 🚨 |

**Escala de colores**: barra horizontal dividida en 5 segmentos (verde, amarillo, naranja, rojo, violeta). Un marcador blanco indica la posición exacta del valor actual dentro de la escala. La posición se calcula sobre un rango de 0 a 14.

**Recomendación OMS**: consejo de protección solar según las guías de la Organización Mundial de la Salud para ese nivel de riesgo.

| Nivel | Recomendación |
|-------|---------------|
| Bajo | No se requiere protección especial. |
| Moderado | Lentes, sombrero y SPF 30+. Buscar sombra al mediodía. |
| Alto | Reducir exposición entre 10 a.m. y 4 p.m. Ropa manga larga, sombrero, lentes y SPF 30+. |
| Muy alto | Evitar el sol entre 10 a.m. y 4 p.m. Ropa protectora, sombrero, lentes y SPF 50+. |
| Extremo | Evitar exposición si es posible. SPF 50+, ropa oscura, sombrero y sombra siempre. |

---

### Tabla de referencia de niveles

Muestra los 5 niveles UV en tarjetas individuales con:
- Punto de color identificador
- Nombre del nivel
- Rango numérico (UV ≤ N)
- Consejo de protección

Sirve como referencia rápida sin necesidad de recordar los rangos.

---

### Tarjetas de métricas

Cuatro tarjetas en grilla responsive (1 columna en móvil, 2 en tablet, 4 en escritorio).

#### Temperatura

- **Fuente**: sensor DHT22 conectado al GPIO 4 de la ESP32
- **Tipo de sensor**: `temperature`
- **Unidad**: °C
- **Qué mide**: temperatura del aire en el entorno inmediato de la estación
- **Cuándo muestra `--`**: cuando la lectura no llegó o el sensor no está conectado

#### Humedad

- **Fuente**: sensor DHT22 (mismo sensor que temperatura)
- **Tipo de sensor**: `humidity`
- **Unidad**: %
- **Qué mide**: humedad relativa del aire (0% = aire completamente seco, 100% = saturado)
- **Cuándo muestra `--`**: cuando la lectura no llegó o el sensor no está conectado

#### Luz ambiente

- **Fuente**: sensor TEMT6000 conectado al GPIO 34
- **Tipo de sensor**: `ambient_light_raw`
- **Unidad**: adc (valor crudo del ADC de la ESP32, rango 0–4095)
- **Qué mide**: intensidad de luz visible en el entorno. Valor más alto = más luz
- **Referencia orientativa**: valores cercanos a 0 indican oscuridad; valores cercanos a 4095 indican luz solar directa intensa
- **Cuándo muestra `--`**: cuando el sensor no está conectado o no está en el perfil de esta estación

#### Clima local

- **Fuente**: API OpenWeather (`/data/2.5/weather`), cacheado 10 minutos
- **Solo visible**: cuando la estación tiene coordenadas GPS registradas
- **Muestra**:
  - Ciudad y país de la ubicación
  - Ícono meteorológico de OpenWeather
  - Nubosidad (%)
  - Temperatura ambiente según OpenWeather (°C)
  - Velocidad del viento (m/s)
- **Para qué sirve**: contextualizar las lecturas del sensor. Un índice UV bajo con 90% de nubosidad indica que las nubes están bloqueando la radiación, no que el sol sea menos intenso.

---

### Ubicación GPS

Muestra las coordenadas de la estación en formato decimal.

- **LAT**: latitud. Negativo = hemisferio sur.
- **LON**: longitud. Negativo = hemisferio oeste.
- **Fuente de datos**: primero busca sensores `gps_latitude` y `gps_longitude` en la telemetría (GPS en vivo del módulo NEO-6M). Si no los encuentra, usa las coordenadas estáticas del payload (`location.lat` / `location.lng`).

---

## Responsive

| Pantalla | Tarjetas de métricas | Tabla de niveles |
|----------|---------------------|-----------------|
| Móvil | 1 columna | 1 columna |
| Tablet (sm) | 2 columnas | 2 columnas |
| Escritorio (lg) | 4 columnas | 3 columnas |

---

## Cómo interpretar el dashboard de un vistazo

1. **Mirá el número grande y el badge de color** — te dice de inmediato si hay riesgo UV.
2. **Leé la recomendación OMS** — qué protección necesitás en ese momento.
3. **Revisá la nubosidad del clima local** — si el UV es bajo pero la nubosidad es alta, la radiación puede aumentar cuando se despeje.
4. **Comparar temperatura del DHT22 con la de OpenWeather** — una diferencia grande puede indicar que el sensor está expuesto al sol directo (calentamiento por radiación, no temperatura real del aire).
5. **El timestamp en el encabezado** — si está detenido, la ESP32 no está enviando datos. El estado `Esperando telemetría...` también lo indica.
