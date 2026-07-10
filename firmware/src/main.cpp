#include <Arduino.h>
#include <ArduinoJson.h>
#include <WiFi.h>
#include "config/station_config.h"
#include "network/WifiManager.h"
#include "network/MqttClient.h"
#include "network/HttpClient.h"
#include "sensors/DhtSensor.h"
#include "sensors/Ml8511Sensor.h"
#include "sensors/Temt6000Sensor.h"
#include "sensors/Bme280Sensor.h"
#include "sensors/GpsSensor.h"
#include "telemetry/TelemetryPayload.h"

DhtSensor dhtSensor(DHT_PIN, DHT_TYPE);
Ml8511Sensor uvSensor(UV_SENSOR_PIN);
Temt6000Sensor lightSensor(LIGHT_SENSOR_PIN);
Bme280Sensor bme280Sensor(I2C_SDA_PIN, I2C_SCL_PIN, STATION_BME280_ADDRESS);
GpsSensor gpsSensor(GPS_RX_PIN, GPS_TX_PIN);

unsigned long lastTelemetryAt = 0;
unsigned long lastStatusAt = 0;

void publishReading() {
  StaticJsonDocument<3072> payload;
  beginTelemetryPayload(payload);
  JsonArray sensors = payload["sensors"].as<JsonArray>();

  dhtSensor.read(sensors);
  bme280Sensor.read(sensors);
  uvSensor.read(sensors);
  lightSensor.read(sensors);
  gpsSensor.read(sensors);

  serializeJson(payload, Serial);
  Serial.println();

  publishTelemetry(payload);
  // Optional fallback/persistence path through backend HTTP endpoint.
  // postTelemetry(payload);
}

void setup() {
  Serial.begin(115200);
  delay(1000);

  dhtSensor.begin();
  bme280Sensor.begin();
  uvSensor.begin();
  lightSensor.begin();
  gpsSensor.begin();
  connectWifi();
  setupMqtt();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
  }

  if (WiFi.status() == WL_CONNECTED) {
    ensureMqttConnected();
  }

  unsigned long now = millis();
  if (now - lastTelemetryAt >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryAt = now;
    publishReading();
  }

  if (now - lastStatusAt >= STATUS_INTERVAL_MS) {
    lastStatusAt = now;
    publishStatus();
  }
}
