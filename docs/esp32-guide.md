# ESP32 — Guía completa

## Herramientas necesarias

| Herramienta | Cómo instalar |
|-------------|--------------|
| PlatformIO CLI | `pip install platformio` o extensión de VS Code |
| Driver USB CP2102 / CH340 | Depende del modelo de placa — ver abajo |
| Cable USB datos | Muchos cables de carga no transfieren datos |

### Driver USB

La ESP32 usa un chip USB-Serial para comunicarse con la PC. Hay dos chips comunes:

| Chip | Driver | Cuándo usarlo |
|------|--------|---------------|
| CP2102 | [Silicon Labs CP210x](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers) | ESP32 DevKit genérico |
| CH340 | [CH340 driver](https://sparks.gogo.co.nz/ch340.html) | Placas económicas de AliExpress |

macOS 13+ incluye el driver CP2102. Si la placa no aparece en `/dev/cu.*`, instalar el driver manualmente.

Verificar que la placa está conectada:

```bash
ls /dev/cu.*
# Debe aparecer algo como: /dev/cu.usbserial-0001
```

---

## Archivos de credenciales

El firmware tiene dos archivos que nunca deben commitearse. Están en `.gitignore`.

### `firmware/src/config/wifi_credentials.h`

Contiene todas las credenciales de red. Crearlo a partir del ejemplo:

```bash
cd firmware/src/config
cp wifi_credentials.example.h wifi_credentials.h
```

Editar con los valores reales:

```cpp
#pragma once

#define WIFI_SSID     "nombre-de-la-red"
#define WIFI_PASSWORD "contraseña-wifi"

// HiveMQ Cloud — TLS puerto 8883
#define MQTT_HOST     "946fed34e74e411086bb22d9f8d278d8.s1.eu.hivemq.cloud"
#define MQTT_PORT     8883
#define MQTT_USERNAME "uvmayor"
#define MQTT_PASSWORD "Tgrmw1k."

// HTTP fallback — IP local del backend (opcional)
#define HTTP_TELEMETRY_URL "http://192.168.1.x:3000/stations/uv-station-001/readings"
```

**`HTTP_TELEMETRY_URL`**: dejar vacío (`""`) si no se quiere usar el fallback HTTP. El firmware lo chequea antes de intentar la conexión.

### `firmware/src/config/station_config.h`

Define la identidad de esta ESP32. Crearlo a partir del ejemplo:

```bash
cp station_config.example.h station_config.h
```

Editar:

```cpp
#pragma once

#define STATION_ID      "uv-station-001"   // debe coincidir con el id en el backend
#define STATION_NAME    "Estacion UV Principal"
#define SENSOR_PROFILE  "full-weather-uv"

#define STATION_LATITUDE  -34.6000
#define STATION_LONGITUDE -58.4000

#define TELEMETRY_INTERVAL_MS 10000   // cada 10 segundos
#define STATUS_INTERVAL_MS    30000   // heartbeat cada 30 segundos

// Pines — ajustar según cómo esté cableada tu placa
#define DHT_PIN  4
#define DHT_TYPE DHT22
#define UV_SENSOR_PIN    35
#define LIGHT_SENSOR_PIN 34
#define I2C_SDA_PIN 21
#define I2C_SCL_PIN 22
#define STATION_BME280_ADDRESS 0x76
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
```

**`STATION_ID` es lo más crítico.** Si no coincide exactamente con el `id` registrado en el backend via `POST /stations`, toda la telemetría que envíe esta placa será rechazada con 404.

---

## Cableado de sensores

| Sensor | PIN ESP32 | Señal | Notas |
|--------|-----------|-------|-------|
| DHT22 DATA | GPIO 4 | Digital | Requiere resistencia pull-up de 10kΩ entre DATA y 3.3V |
| DHT22 VCC | 3.3V | Alimentación | También funciona con 5V en algunos módulos |
| DHT22 GND | GND | Tierra | — |
| ML8511 OUT | GPIO 35 | Analógico | GPIO 35 es input-only en ESP32 — correcto para analógico |
| ML8511 VCC | 3.3V | Alimentación | No usar 5V |
| ML8511 GND | GND | Tierra | — |
| TEMT6000 OUT | GPIO 34 | Analógico | GPIO 34 es input-only — correcto |
| BME280 SDA | GPIO 21 | I2C data | — |
| BME280 SCL | GPIO 22 | I2C clock | — |
| BME280 VCC | 3.3V | Alimentación | — |
| GPS TX → ESP RX | GPIO 16 | Serial | TX del GPS al RX de la ESP32 |
| GPS RX → ESP TX | GPIO 17 | Serial | RX del GPS al TX de la ESP32 |

**GPIOs 34 y 35 son input-only** — no tienen resistencia pull-up interna. Solo sirven para leer señales analógicas o digitales externas, no para salidas.

---

## Compilar y subir el código

### Compilar sin subir (verificar que compila)

```bash
cd firmware
pio run
```

Si hay errores de compilación, el output es claro. Los errores más comunes son archivos de credenciales faltantes (`wifi_credentials.h` o `station_config.h`).

### Subir a la ESP32

```bash
pio run --target upload --upload-port /dev/cu.usbserial-XXXX
```

Reemplazar `XXXX` con el puerto real. Para encontrarlo:

```bash
ls /dev/cu.*
```

### Monitorear la salida serial

```bash
pio device monitor --port /dev/cu.usbserial-XXXX --baud 115200
```

O en un solo comando (compilar + subir + monitorear):

```bash
pio run --target upload --upload-port /dev/cu.usbserial-XXXX && \
pio device monitor --port /dev/cu.usbserial-XXXX --baud 115200
```

### Salida serial esperada al arrancar

```
Connecting to WiFi..... connected
MQTT connected
Publishing telemetry: {"stationId":"uv-station-001","sensors":[...]}
MQTT telemetry publish ok (312 bytes)
MQTT status publish ok (98 bytes)
```

Si WiFi no conecta, se queda imprimiendo puntos indefinidamente — verificar SSID y contraseña.  
Si MQTT falla, imprime `MQTT connect failed` — verificar host, puerto y credenciales.

---

## Cómo funciona el firmware internamente

### Loop principal

El firmware no usa `delay()` global. Usa timestamps para ejecutar tareas en intervalos sin bloquear el loop:

```cpp
void loop() {
  ensureMqttConnected();   // si perdió conexión, reintenta

  unsigned long now = millis();

  if (now - lastTelemetryAt >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryAt = now;
    publishReading();   // leer sensores → publicar MQTT
  }

  if (now - lastStatusAt >= STATUS_INTERVAL_MS) {
    lastStatusAt = now;
    publishStatus();    // heartbeat de estado
  }
}
```

`millis()` devuelve los milisegundos desde que encendió la placa. Después de ~49 días hace overflow y vuelve a 0 — no es problema para esta aplicación.

### Timestamp

El firmware pone `timestamp: nullptr` en el payload. El backend asigna el timestamp del servidor al recibir la lectura. Esto evita problemas de sincronización de reloj — la ESP32 no tiene RTC y su tiempo interno no es confiable sin NTP.

```cpp
doc["timestamp"] = nullptr;  // el backend asigna el timestamp real
```

### Conexión MQTT — clientId único

El `clientId` incluye el MAC address de la placa:

```cpp
String clientId = String(STATION_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);
// resultado: "uv-station-001-a3f9c2"
```

Dos placas con el mismo `STATION_ID` tendrían `clientId` diferentes gracias al MAC. Si usaran el mismo `clientId`, HiveMQ desconectaría a una al conectar la otra.

### TLS sin validación de certificado

```cpp
secureWifiClient.setInsecure();
```

La conexión a HiveMQ es **encriptada** (TLS) pero el firmware no verifica el certificado del broker. Cualquier servidor con certificado válido o inválido sería aceptado. Para producción, reemplazar con certificate pinning del CA de HiveMQ.

### Buffer MQTT

```cpp
mqtt.setBufferSize(4096);
```

El payload JSON puede llegar a 3 KB con muchos sensores. El buffer por defecto de PubSubClient es 256 bytes — demasiado chico. Está aumentado a 4 KB.

---

## Sensores — detalles técnicos

### DHT22 (temperatura y humedad)

- Lee temperatura y humedad en una sola llamada
- Si la lectura falla, devuelve `NaN` — el firmware lo detecta y omite el sensor en ese ciclo
- Tiempo mínimo entre lecturas: 2 segundos — no llamar más seguido
- El DHT22 es más preciso que el DHT11 (±0.5°C vs ±2°C)

```cpp
if (isnan(temperature) || isnan(humidity)) {
  Serial.println("DHT read failed");
  return false;   // no agrega nada al payload
}
```

### ML8511 (índice UV)

El sensor devuelve un voltaje analógico proporcional a la intensidad UV. El firmware hace 10 lecturas y las promedia para reducir ruido:

```cpp
for (int i = 0; i < samples; i++) {
  sum += analogRead(pin);
  delay(5);
}
int raw = sum / samples;
```

**Conversión ADC → voltaje:**
```
voltaje = (raw / 4095.0) × 3.3V
```

**Conversión voltaje → índice UV (fórmula actual):**
```
uvIndex = (voltaje - 1.0) × 10.0
```

**Esta fórmula es un placeholder de MVP.** El ML8511 tiene una curva no lineal que varía según la tensión de alimentación, temperatura y el lote de fabricación del chip. Para lecturas precisas, calibrar contra un medidor UV de referencia y reemplazar la función `voltageToUvIndex()` en `Ml8511Sensor.cpp`.

El ADC del ESP32 también tiene no-linealidades entre 0V y ~0.1V y entre ~3.1V y 3.3V. Para mayor precisión usar un divisor de tensión o el pin de referencia de 3.3V del ML8511.

El firmware publica tres valores del ML8511: el raw ADC, el voltaje calculado y el índice UV estimado. Esto permite depurar la calibración desde el dashboard.

### BME280 (temperatura, humedad, presión)

Sensor I2C. Si no está conectado, `begin()` falla silenciosamente y `read()` no agrega nada al payload. Dirección I2C por defecto: `0x76`. Algunas placas usan `0x77` — cambiar `STATION_BME280_ADDRESS` si es el caso.

### TEMT6000 (luz ambiente)

Sensor de luz visible analógico. Devuelve el valor crudo del ADC (0–4095). No hay conversión a lux implementada — el dashboard muestra el raw directamente.

---

## Dependencias del firmware

Declaradas en `platformio.ini`:

| Librería | Versión | Para qué |
|----------|---------|---------|
| `adafruit/DHT sensor library` | ^1.4.6 | DHT11 y DHT22 |
| `adafruit/Adafruit BME280 Library` | ^2.2.4 | BME280 |
| `bblanchon/ArduinoJson` | ^7.2.1 | Construir el JSON del payload |
| `knolleary/PubSubClient` | ^2.8 | Cliente MQTT |
| `mikalhart/TinyGPSPlus` | ^1.1.0 | Parsear NMEA del GPS |

PlatformIO las descarga automáticamente al compilar por primera vez.

---

## Problemas comunes

### La placa no aparece en `/dev/cu.*`

- Probar otro cable USB (muchos cables de carga no tienen líneas de datos)
- Instalar el driver del chip USB-Serial de la placa (CP2102 o CH340)
- En macOS: System Settings → Privacy & Security → verificar que el driver está permitido

### WiFi no conecta

- Verificar que `WIFI_SSID` y `WIFI_PASSWORD` en `wifi_credentials.h` son exactos (mayúsculas importan)
- El ESP32 solo soporta redes **2.4 GHz** — no conecta a 5 GHz
- Verificar que la red no requiere portal web (redes de hotel, corporativas)

### MQTT connect failed

- Verificar `MQTT_HOST`, `MQTT_PORT`, `MQTT_USERNAME` y `MQTT_PASSWORD`
- El puerto debe ser `8883` (TLS) para HiveMQ Cloud, no `1883`
- Verificar que las credenciales de HiveMQ son las del cluster correcto
- Si el log muestra `-2`: no resolvió el hostname DNS — problema de WiFi o DNS

### DHT read failed

- El DHT22 necesita una resistencia pull-up de 10kΩ entre el pin DATA y 3.3V
- Si usa un módulo (breakout board), la resistencia ya está incluida
- Verificar que el pin en `station_config.h` coincide con el cableado físico

### El backend rechaza la telemetría con 404

- El `STATION_ID` en el firmware no coincide con el `id` registrado en el backend
- Registrar la estación via `POST /stations` con el mismo `id` que tiene el firmware

### El payload se trunca o no llega completo

- El buffer MQTT está a 4096 bytes en el código. Si el payload supera eso, se trunca
- Con muchos sensores o campos extra, aumentar `mqtt.setBufferSize()` en `MqttClient.cpp`

### El índice UV siempre da 0

- El ML8511 necesita al menos ~1V para dar lecturas positivas con la fórmula actual
- Si el voltaje leído es menor a 1V (valor ADC < ~1241), el resultado es 0 por la fórmula MVP
- En oscuridad o bajo UV real, esto es correcto. Si da 0 con sol directo, revisar el cableado

---

## Checklist antes de flashear

```
[ ] wifi_credentials.h creado a partir del ejemplo
[ ] WIFI_SSID y WIFI_PASSWORD correctos
[ ] MQTT_HOST = cluster HiveMQ Cloud correcto
[ ] MQTT_PORT = 8883
[ ] MQTT_USERNAME y MQTT_PASSWORD correctos
[ ] station_config.h creado a partir del ejemplo
[ ] STATION_ID coincide exactamente con la estación registrada en el backend
[ ] Los pines DHT_PIN, UV_SENSOR_PIN etc. coinciden con el cableado físico
[ ] main.cpp solo instancia los sensores que están conectados
[ ] pio run  →  compila sin errores
[ ] pio run --target upload  →  se sube sin errores
[ ] pio device monitor  →  "WiFi connected" y "MQTT connected"
[ ] curl GET /stations/:id/latest  →  llegan lecturas al backend
```
