#pragma once

#include <TinyGPSPlus.h>
#include "Sensor.h"

class GpsSensor : public Sensor {
public:
  GpsSensor(uint8_t rxPin, uint8_t txPin);
  void begin() override;
  bool read(JsonArray sensors) override;

private:
  uint8_t rxPin;
  uint8_t txPin;
  TinyGPSPlus gps;
  void drainSerial(unsigned long windowMs);
};
