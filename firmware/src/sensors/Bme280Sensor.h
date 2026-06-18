#pragma once

#include <Adafruit_BME280.h>
#include "Sensor.h"

class Bme280Sensor : public Sensor {
public:
  Bme280Sensor(uint8_t sdaPin, uint8_t sclPin, uint8_t address);
  void begin() override;
  bool read(JsonArray sensors) override;

private:
  uint8_t sdaPin;
  uint8_t sclPin;
  uint8_t address;
  bool available = false;
  uint8_t activeAddress = 0;
  Adafruit_BME280 bme;
};
