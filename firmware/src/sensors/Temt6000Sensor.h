#pragma once

#include "Sensor.h"

class Temt6000Sensor : public Sensor {
public:
  explicit Temt6000Sensor(uint8_t analogPin);
  void begin() override;
  bool read(JsonArray sensors) override;

private:
  uint8_t pin;
  float rawToVoltage(int raw) const;
};
