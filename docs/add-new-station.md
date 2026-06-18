# Agregar una nueva estación ESP32

Esta guía cubre el registro de una nueva estación en el backend y el flasheo del firmware a una segunda (o tercera) ESP32 con su propio conjunto de sensores.

## Resumen

Cada estación requiere dos cosas para funcionar:

1. **Un registro en el backend** — el backend rechaza la telemetría de cualquier `stationId` que no conozca.
2. **Un build de firmware** — una imagen de firmware compilada con ese `stationId` y el cableado correcto de sensores.

Ambos deben coincidir. Si el `stationId` en el firmware no coincide con el registrado en el backend, las lecturas serán descartadas silenciosamente.

---

## Paso 1 — Registrar la estación en el backend

El backend debe estar corriendo. Enviar una petición `POST /stations` con los datos de la nueva estación.

### Usando curl

```bash
curl -X POST http://localhost:3000/stations \
  -H "Content-Type: application/json" \
  -d '{
    "id": "uv-station-002",
    "name": "Estación UV Terraza",
    "sensorProfile": "uv-dht",
    "enabled": true,
    "location": {
      "lat": -34.601,
      "lng": -58.382
    }
  }'
```

### Referencia de campos

| Campo | Requerido | Descripción |
|-------|-----------|-------------|
| `id` | sí | Identificador único. Debe coincidir exactamente con `STATION_ID` en el firmware. |
| `name` | sí | Etiqueta legible por humanos mostrada en el dashboard. |
| `sensorProfile` | sí | String libre que describe el conjunto de sensores (ej. `uv-dht`, `full-weather-uv`). |
| `enabled` | no | Por defecto `true`. Setear en `false` para pausar la ingesta sin eliminar. |
| `location` | no | Coordenadas GPS para visualización en mapa. |

### Verificar que la estación fue creada

```bash
curl http://localhost:3000/stations
```

La respuesta debe incluir la nueva estación en la lista.

---

## Paso 2 — Configurar el firmware

Navegar al directorio de configuración del firmware:

```bash
cd firmware/src/config
```

Copiar el archivo de configuración de ejemplo para la nueva estación:

```bash
cp station_config.example.h station_config.h
```

Editar `station_config.h` y configurar la identidad de la estación:

```cpp
#define STATION_ID   "uv-station-002"       // debe coincidir con el id registrado en el Paso 1
#define STATION_NAME "Estacion UV Terraza"
#define SENSOR_PROFILE "uv-dht"
#define STATION_LATITUDE  -34.6010
#define STATION_LONGITUDE -58.3820

#define TELEMETRY_INTERVAL_MS 10000   // publicar datos de sensores cada 10 segundos
#define STATUS_INTERVAL_MS    30000   // enviar heartbeat cada 30 segundos
```

### Configurar los pines de sensores

Todavía en `station_config.h`, setear los pines GPIO para los sensores que tiene cableados esta ESP32:

```cpp
// DHT22 — temperatura y humedad
#define DHT_PIN  4
#define DHT_TYPE DHT22

// ML8511 — índice UV (analógico)
#define UV_SENSOR_PIN 35

// TEMT6000 — luz ambiental (analógico, opcional)
#define LIGHT_SENSOR_PIN 34

// BME280 — temperatura, humedad, presión (I2C, opcional)
#define I2C_SDA_PIN 21
#define I2C_SCL_PIN 22
#define STATION_BME280_ADDRESS 0x76
```

Definir solo los pines de los sensores que están físicamente conectados. Los sensores con pines incorrectos fallarán silenciosamente o devolverán valores erróneos.

---

## Paso 3 — Seleccionar los sensores activos en main.cpp

`main.cpp` instancia todos los sensores y llama a `read()` en todos ellos. Si la nueva ESP32 solo tiene un subconjunto, comentar los que no se usan.

### Ejemplo: ESP32 con solo DHT22 y ML8511

```cpp
// Instanciar solo los sensores que tiene esta placa
DhtSensor    dhtSensor(DHT_PIN, DHT_TYPE);
Ml8511Sensor uvSensor(UV_SENSOR_PIN);
// Temt6000Sensor lightSensor(LIGHT_SENSOR_PIN);   // no cableado
// Bme280Sensor   bme280Sensor(I2C_SDA_PIN, I2C_SCL_PIN, STATION_BME280_ADDRESS);  // no cableado
// GpsSensor      gpsSensor(GPS_RX_PIN, GPS_TX_PIN);  // no cableado

void publishReading() {
  StaticJsonDocument<3072> payload;
  beginTelemetryPayload(payload);
  JsonArray sensors = payload["sensors"].as<JsonArray>();

  dhtSensor.read(sensors);   // agrega temperatura + humedad
  uvSensor.read(sensors);    // agrega uv_index
  // lightSensor.read(sensors);
  // bme280Sensor.read(sensors);
  // gpsSensor.read(sensors);

  publishTelemetry(payload);
}

void setup() {
  Serial.begin(115200);
  dhtSensor.begin();
  uvSensor.begin();
  // lightSensor.begin();
  // bme280Sensor.begin();
  // gpsSensor.begin();
  connectWifi();
  setupMqtt();
}
```

El array `sensors[]` del payload solo contendrá lecturas de los sensores que llamaron a `read()`. El backend y el frontend manejan esto dinámicamente — no se requieren cambios en ellos.

---

## Paso 4 — Configurar credenciales WiFi y MQTT

Verificar `wifi_credentials.h`. Si la nueva ESP32 se conecta al mismo WiFi y broker HiveMQ, no se necesitan cambios. Si se conecta a una red diferente:

```bash
cp wifi_credentials.example.h wifi_credentials.h
```

Editar `wifi_credentials.h`:

```cpp
#define WIFI_SSID     "nombre-de-red"
#define WIFI_PASSWORD "contraseña-wifi"

#define MQTT_HOST     "tu-cluster.hivemq.cloud"
#define MQTT_PORT     8883
#define MQTT_USER     "tu-usuario-hivemq"
#define MQTT_PASSWORD "tu-contraseña-hivemq"

#define BACKEND_HOST  "192.168.1.x"   // IP local del backend NestJS
#define BACKEND_PORT  3000
```

Este archivo está en gitignore. Nunca commitear el archivo real.

---

## Paso 5 — Build y flash

Conectar la nueva ESP32 por USB y encontrar su puerto:

```bash
ls /dev/cu.*
```

Build y upload:

```bash
cd firmware
pio run --target upload --upload-port /dev/cu.usbserial-XXXX
```

Monitorear la salida serial para confirmar que la estación conecta y publica:

```bash
pio device monitor --port /dev/cu.usbserial-XXXX --baud 115200
```

Salida esperada:

```
Connecting to WiFi...
WiFi connected. IP: 192.168.1.42
Connecting to MQTT broker...
MQTT connected.
Publishing telemetry: {"stationId":"uv-station-002","timestamp":"...","sensors":[...]}
```

---

## Paso 6 — Verificar en el backend

Verificar que llegue telemetría:

```bash
curl http://localhost:3000/stations/uv-station-002/latest
```

Debe verse la lectura más reciente de la nueva estación.

---

## Agregar un tipo de sensor completamente nuevo

Si la nueva ESP32 usa un sensor que todavía no existe en el firmware (ej. un sensor de humedad de suelo):

1. Crear `sensors/SoilSensor.h` y `sensors/SoilSensor.cpp` extendiendo la clase base `Sensor`.
2. Implementar `begin()` y `read(JsonArray sensors)`.
3. En `read()`, agregar un objeto al array `sensors`:

```cpp
bool SoilSensor::read(JsonArray sensors) {
  int raw = analogRead(_pin);
  float moisture = map(raw, 0, 4095, 0, 100);

  JsonObject obj = sensors.createNestedObject();
  obj["type"]  = "soil_moisture";
  obj["label"] = "Soil Moisture";
  obj["value"] = moisture;
  obj["unit"]  = "%";
  return true;
}
```

4. Agregarlo a `main.cpp` como cualquier otro sensor.

No se requieren cambios en el backend ni en el frontend. El array `sensors[]` es dinámico — los nuevos tipos aparecen automáticamente en las tarjetas del dashboard.

---

## Checklist de verificación

- [ ] `POST /stations` con el nuevo `stationId`, nombre y perfil de sensores
- [ ] `station_config.h` — configurar `STATION_ID`, pines e intervalos
- [ ] `main.cpp` — comentar los sensores que no están cableados en esta placa
- [ ] `wifi_credentials.h` — verificar credenciales (copiar del ejemplo si es necesario)
- [ ] `pio run --target upload` — flashear el firmware
- [ ] `curl /stations/:stationId/latest` — confirmar que llegan lecturas
