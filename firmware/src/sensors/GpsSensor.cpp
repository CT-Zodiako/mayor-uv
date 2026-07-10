#include "GpsSensor.h"
#include <Arduino.h>

GpsSensor::GpsSensor(uint8_t rxPin, uint8_t txPin) : rxPin(rxPin), txPin(txPin) {}

void GpsSensor::begin() {
  Serial2.begin(9600, SERIAL_8N1, rxPin, txPin);
  Serial.printf("GPS serial initialized RX=%u TX=%u\n", rxPin, txPin);
}

bool GpsSensor::read(JsonArray sensors) {
  drainSerial(500);

  bool connected = gps.location.isValid();

  JsonObject satellites = sensors.add<JsonObject>();
  satellites["type"] = "gps_satellites";
  satellites["label"] = "GPS Satellites";
  satellites["status"] = connected ? "ok" : "disconnected";
  if (gps.satellites.isValid()) satellites["value"] = gps.satellites.value();
  satellites["unit"] = "count";

  JsonObject hdop = sensors.add<JsonObject>();
  hdop["type"] = "gps_hdop";
  hdop["label"] = "GPS HDOP";
  hdop["status"] = connected ? "ok" : "disconnected";
  if (gps.hdop.isValid()) hdop["value"] = gps.hdop.hdop();
  hdop["unit"] = "hdop";

  if (!connected) {
    Serial.println("GPS location not fixed yet");
    return true;
  }

  JsonObject latitude = sensors.add<JsonObject>();
  latitude["type"] = "gps_latitude";
  latitude["label"] = "GPS Latitude";
  latitude["status"] = "ok";
  latitude["value"] = gps.location.lat();
  latitude["unit"] = "deg";

  JsonObject longitude = sensors.add<JsonObject>();
  longitude["type"] = "gps_longitude";
  longitude["label"] = "GPS Longitude";
  longitude["status"] = "ok";
  longitude["value"] = gps.location.lng();
  longitude["unit"] = "deg";

  JsonObject speed = sensors.add<JsonObject>();
  speed["type"] = "gps_speed";
  speed["label"] = "GPS Speed";
  speed["status"] = "ok";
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
