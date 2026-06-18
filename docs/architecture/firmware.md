# Arquitectura del firmware

**Plataforma**: ESP32  
**Sistema de build**: PlatformIO  
**Lenguaje**: C++17

## Estructura del código fuente

```
firmware/
  platformio.ini
  src/
    main.cpp
    config/
      station_config.h          ← identidad de la estación y perfil de sensores
      station_config.example.h  ← plantilla segura (sin secretos)
      wifi_credentials.h        ← SSID/contraseña WiFi (en gitignore)
      wifi_credentials.example.h
    sensors/
      Sensor.h                  ← clase base abstracta
      DhtSensor.h / .cpp        ← DHT11/DHT22 temperatura + humedad
      Ml8511Sensor.h / .cpp     ← ML8511 índice UV analógico
      Bme280Sensor.h / .cpp     ← BME280 temperatura + humedad + presión
      Temt6000Sensor.h / .cpp   ← TEMT6000 luz ambiental
      GpsSensor.h / .cpp        ← GPS (futuro / opcional)
    network/
      WifiManager.h / .cpp      ← conexión WiFi + reconexión automática
      MqttClient.h / .cpp       ← publicación MQTT TLS a HiveMQ
      HttpClient.h / .cpp       ← fallback HTTP al backend REST
    telemetry/
      TelemetryPayload.h        ← constructor del payload JSON
```

## Abstracción de sensores

Todos los sensores implementan la clase base abstracta `Sensor` definida en `Sensor.h`. Esto permite que `main.cpp` itere un `std::vector<Sensor*>` y llame a `read()` en cada uno sin conocer el tipo concreto.

```cpp
class Sensor {
public:
  virtual void begin() = 0;
  virtual bool read(JsonArray sensors) = 0;
};
```

Cada `SensorReading` incluye `type`, `label`, `value` y `unit` — coincidiendo con el contrato del payload de telemetría esperado por el backend.

## Configuración de la estación

`station_config.h` define la identidad del dispositivo:

```cpp
#define STATION_ID      "uv-station-001"
#define STATION_NAME    "Estación UV Principal"
#define SENSOR_PROFILE  "uv-dht"
```

Este archivo está en gitignore. Usar `station_config.example.h` como punto de partida. El `STATION_ID` debe coincidir con una estación registrada en el backend NestJS antes de que se acepte cualquier telemetría.

## Comportamiento del loop principal

1. Conectar a WiFi (`WifiManager`).
2. Conectar a HiveMQ por TLS (`MqttClient`).
3. Loop cada N segundos:
   - Llamar a `read()` en cada sensor.
   - Construir el payload JSON con `TelemetryPayload`.
   - Publicar a `uv-station/{STATION_ID}/telemetry`.
   - Opcionalmente hacer POST al endpoint HTTP del backend como fallback.
   - Enviar heartbeat a `uv-station/{STATION_ID}/status`.
4. Reconectar WiFi y MQTT automáticamente ante desconexión.

## Conexión MQTT

El firmware se conecta a HiveMQ Cloud usando TLS (puerto 8883). Las credenciales se almacenan en `wifi_credentials.h` (en gitignore):

```cpp
#define MQTT_HOST     "tu-cluster.hivemq.cloud"
#define MQTT_PORT     8883
#define MQTT_USER     "tu-usuario"
#define MQTT_PASSWORD "tu-contraseña"
```

Usar `wifi_credentials.example.h` como plantilla. Nunca commitear el archivo real de credenciales.

## Agregar un nuevo sensor

1. Crear `MiSensor.h` y `MiSensor.cpp` en `sensors/` extendiendo `Sensor`.
2. Implementar `begin()`, `read()` y `type()`.
3. Agregar una instancia al vector de sensores en `main.cpp`.
4. No se requieren cambios en la telemetría, la red ni las capas del backend.

## Build y flash

```bash
cd firmware

# Solo build
pio run

# Build y flash
pio run --target upload --upload-port /dev/cu.usbserial-XXXX

# Monitor serial
pio device monitor --port /dev/cu.usbserial-XXXX --baud 115200
```

Reemplazar `/dev/cu.usbserial-XXXX` con el puerto real del dispositivo. En macOS, listar los puertos disponibles con `ls /dev/cu.*`.
