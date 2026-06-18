#include "DhtSensor.h"
#include <Arduino.h>

DhtSensor::DhtSensor(uint8_t pin, uint8_t type) : dht(pin, type) {}

void DhtSensor::begin() {
  dht.begin();
}

bool DhtSensor::read(JsonArray sensors) {
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();

  if (isnan(temperature) || isnan(humidity)) {
    Serial.println("DHT read failed");
    return false;
  }

  JsonObject temp = sensors.add<JsonObject>();
  temp["type"] = "temperature";
  temp["label"] = "Temperature";
  temp["value"] = temperature;
  temp["unit"] = "°C";

  JsonObject hum = sensors.add<JsonObject>();
  hum["type"] = "humidity";
  hum["label"] = "Humidity";
  hum["value"] = humidity;
  hum["unit"] = "%";

  return true;
}
