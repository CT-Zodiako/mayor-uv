#pragma once

#include "Sensor.h"

class Ml8511Sensor : public Sensor {
public:
  explicit Ml8511Sensor(uint8_t analogPin);
  void begin() override;
  bool read(JsonArray sensors) override;

private:
  uint8_t pin;
  float rawToVoltage(int raw) const;
  float voltageToUvIndex(float voltage) const;
};
