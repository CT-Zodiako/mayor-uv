#include "GpsSensor.h"
#include <Arduino.h>

GpsSensor::GpsSensor(uint8_t rxPin, uint8_t txPin) : rxPin(rxPin), txPin(txPin) {}

void GpsSensor::begin() {
  Serial2.begin(9600, SERIAL_8N1, rxPin, txPin);
  Serial.printf("GPS serial initialized RX=%u TX=%u\n", rxPin, txPin);
}

bool GpsSensor::read(JsonArray sensors) {
  drainSerial(500);

  JsonObject satellites = sensors.add<JsonObject>();
  satellites["type"] = "gps_satellites";
  satellites["label"] = "GPS Satellites";
  satellites["value"] = gps.satellites.isValid() ? gps.satellites.value() : 0;
  satellites["unit"] = "count";

  JsonObject hdop = sensors.add<JsonObject>();
  hdop["type"] = "gps_hdop";
  hdop["label"] = "GPS HDOP";
  hdop["value"] = gps.hdop.isValid() ? gps.hdop.hdop() : 0;
  hdop["unit"] = "hdop";

  if (!gps.location.isValid()) {
    Serial.println("GPS location not fixed yet");
    return false;
  }

  JsonObject latitude = sensors.add<JsonObject>();
  latitude["type"] = "gps_latitude";
  latitude["label"] = "GPS Latitude";
  latitude["value"] = gps.location.lat();
  latitude["unit"] = "deg";

  JsonObject longitude = sensors.add<JsonObject>();
  longitude["type"] = "gps_longitude";
  longitude["label"] = "GPS Longitude";
  longitude["value"] = gps.location.lng();
  longitude["unit"] = "deg";

  JsonObject speed = sensors.add<JsonObject>();
  speed["type"] = "gps_speed";
  speed["label"] = "GPS Speed";
  speed["value"] = gps.speed.isValid() ? gps.speed.kmph() : 0;
  speed["unit"] = "km/h";

  return true;
}

void GpsSensor::drainSerial(unsigned long windowMs) {
  unsigned long start = millis();
  while (millis() - start < windowMs) {
    while (Serial2.available() > 0) {
      gps.encode(Serial2.read());
    }
    delay(1);
  }
}
