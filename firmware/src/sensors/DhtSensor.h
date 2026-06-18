#pragma once

#include <DHT.h>
#include "Sensor.h"

class DhtSensor : public Sensor {
public:
  DhtSensor(uint8_t pin, uint8_t type);
  void begin() override;
  bool read(JsonArray sensors) override;

private:
  DHT dht;
};
