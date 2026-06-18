#include "Temt6000Sensor.h"
#include <Arduino.h>

Temt6000Sensor::Temt6000Sensor(uint8_t analogPin) : pin(analogPin) {}

void Temt6000Sensor::begin() {
  pinMode(pin, INPUT);
  analogReadResolution(12);
}

bool Temt6000Sensor::read(JsonArray sensors) {
  constexpr int samples = 10;
  long sum = 0;

  for (int i = 0; i < samples; i++) {
    sum += analogRead(pin);
    delay(5);
  }

  int raw = sum / samples;
  float voltage = rawToVoltage(raw);

  JsonObject lightRaw = sensors.add<JsonObject>();
  lightRaw["type"] = "ambient_light_raw";
  lightRaw["label"] = "Ambient Light Raw ADC";
  lightRaw["value"] = raw;
  lightRaw["unit"] = "adc";

  JsonObject lightVoltage = sensors.add<JsonObject>();
  lightVoltage["type"] = "ambient_light_voltage";
  lightVoltage["label"] = "Ambient Light Voltage";
  lightVoltage["value"] = voltage;
  lightVoltage["unit"] = "V";

  return true;
}

float Temt6000Sensor::rawToVoltage(int raw) const {
  return (raw / 4095.0f) * 3.3f;
}
