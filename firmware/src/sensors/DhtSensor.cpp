#include "DhtSensor.h"
#include <Arduino.h>

DhtSensor::DhtSensor(uint8_t pin, uint8_t type) : dht(pin, type) {}

void DhtSensor::begin() {
  dht.begin();
}

bool DhtSensor::read(JsonArray sensors) {
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();

  bool connected = !isnan(temperature) && !isnan(humidity);

  if (!connected) {
    Serial.println("DHT read failed");
  }

  JsonObject temp = sensors.add<JsonObject>();
  temp["type"] = "temperature";
  temp["label"] = "Temperature";
  temp["status"] = connected ? "ok" : "disconnected";
  if (connected) temp["value"] = temperature;
  temp["unit"] = "°C";

  JsonObject hum = sensors.add<JsonObject>();
  hum["type"] = "humidity";
  hum["label"] = "Humidity";
  hum["status"] = connected ? "ok" : "disconnected";
  if (connected) hum["value"] = humidity;
  hum["unit"] = "%";

  return true;
}
