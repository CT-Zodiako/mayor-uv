#pragma once

#include <ArduinoJson.h>
#include "../config/station_config.h"

inline void beginTelemetryPayload(JsonDocument& doc) {
  doc["stationId"] = STATION_ID;
  doc["stationName"] = STATION_NAME;
  doc["sensorProfile"] = SENSOR_PROFILE;
  doc["timestamp"] = nullptr; // Backend should assign server timestamp for MVP.

  JsonObject location = doc["location"].to<JsonObject>();
  location["lat"] = STATION_LATITUDE;
  location["lng"] = STATION_LONGITUDE;

  doc["sensors"].to<JsonArray>();
}

inline const char* telemetryTopic() {
  static String topic = String("uv-station/") + STATION_ID + "/telemetry";
  return topic.c_str();
}

inline const char* statusTopic() {
  static String topic = String("uv-station/") + STATION_ID + "/status";
  return topic.c_str();
}
