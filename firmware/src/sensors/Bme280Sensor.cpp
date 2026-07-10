#include "Bme280Sensor.h"
#include <Arduino.h>
#include <Wire.h>

Bme280Sensor::Bme280Sensor(uint8_t sdaPin, uint8_t sclPin, uint8_t address)
  : sdaPin(sdaPin), sclPin(sclPin), address(address) {}

void Bme280Sensor::begin() {
  Wire.begin(sdaPin, sclPin);

  uint8_t fallbackAddress = address == 0x76 ? 0x77 : 0x76;
  available = bme.begin(address, &Wire);
  activeAddress = address;

  if (!available) {
    Serial.printf("BME280 not found at 0x%02X, trying 0x%02X\n", address, fallbackAddress);
    available = bme.begin(fallbackAddress, &Wire);
    activeAddress = fallbackAddress;
  }

  if (!available) {
    Serial.printf("BME280 not found on SDA=%u SCL=%u at 0x76/0x77\n", sdaPin, sclPin);
    Serial.println("WARNING: BME280 temperature/pressure/humidity sensor is NOT connected.");
    return;
  }

  Serial.printf("BME280 initialized at 0x%02X\n", activeAddress);
}

bool Bme280Sensor::read(JsonArray sensors) {
  JsonObject temp = sensors.add<JsonObject>();
  temp["type"] = "temperature_bme280";
  temp["label"] = "Temperature BME280";
  temp["status"] = available ? "ok" : "disconnected";
  if (available) temp["value"] = bme.readTemperature();
  temp["unit"] = "°C";

  JsonObject humidity = sensors.add<JsonObject>();
  humidity["type"] = "humidity_bme280";
  humidity["label"] = "Humidity BME280";
  humidity["status"] = available ? "ok" : "disconnected";
  if (available) humidity["value"] = bme.readHumidity();
  humidity["unit"] = "%";

  JsonObject pressure = sensors.add<JsonObject>();
  pressure["type"] = "pressure";
  pressure["label"] = "Pressure";
  pressure["status"] = available ? "ok" : "disconnected";
  if (available) pressure["value"] = bme.readPressure() / 100.0F;
  pressure["unit"] = "hPa";

  JsonObject altitude = sensors.add<JsonObject>();
  altitude["type"] = "altitude_estimated";
  altitude["label"] = "Estimated Altitude";
  altitude["status"] = available ? "ok" : "disconnected";
  if (available) altitude["value"] = bme.readAltitude(1013.25F);
  altitude["unit"] = "m";

  return true;
}
