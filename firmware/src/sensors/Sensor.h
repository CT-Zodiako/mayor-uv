#pragma once

#include <ArduinoJson.h>

class Sensor {
public:
  virtual ~Sensor() = default;
  virtual void begin() = 0;
  virtual bool read(JsonArray sensors) = 0;
};
