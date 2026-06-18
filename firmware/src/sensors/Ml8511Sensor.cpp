#include "Ml8511Sensor.h"
#include <Arduino.h>

Ml8511Sensor::Ml8511Sensor(uint8_t analogPin) : pin(analogPin) {}

void Ml8511Sensor::begin() {
  pinMode(pin, INPUT);
  analogReadResolution(12);
}

bool Ml8511Sensor::read(JsonArray sensors) {
  constexpr int samples = 10;
  long sum = 0;

  for (int i = 0; i < samples; i++) {
    sum += analogRead(pin);
    delay(5);
  }

  int raw = sum / samples;
  float voltage = rawToVoltage(raw);
  float uvIndex = voltageToUvIndex(voltage);

  JsonObject uvRaw = sensors.add<JsonObject>();
  uvRaw["type"] = "uv_raw";
  uvRaw["label"] = "UV Raw ADC";
  uvRaw["value"] = raw;
  uvRaw["unit"] = "adc";

  JsonObject uvVoltage = sensors.add<JsonObject>();
  uvVoltage["type"] = "uv_voltage";
  uvVoltage["label"] = "UV Voltage";
  uvVoltage["value"] = voltage;
  uvVoltage["unit"] = "V";

  JsonObject uvIndexSensor = sensors.add<JsonObject>();
  uvIndexSensor["type"] = "uv_index";
  uvIndexSensor["label"] = "UV Index";
  uvIndexSensor["value"] = uvIndex;
  uvIndexSensor["unit"] = "UV";

  return true;
}

float Ml8511Sensor::rawToVoltage(int raw) const {
  return (raw / 4095.0f) * 3.3f;
}

float Ml8511Sensor::voltageToUvIndex(float voltage) const {
  // Placeholder calibration for MVP. Calibrate against a trusted UV reference.
  float index = (voltage - 1.0f) * 10.0f;
  return index < 0.0f ? 0.0f : index;
}
