#include "HttpClient.h"
#include <Arduino.h>
#include <HTTPClient.h>
#include "../config/wifi_credentials.h"

bool postTelemetry(JsonDocument& payload) {
  // Optional MVP fallback path. Keep disabled unless HTTP_TELEMETRY_URL is configured.
  if (String(HTTP_TELEMETRY_URL).length() == 0) {
    return false;
  }

  HTTPClient http;
  String body;
  serializeJson(payload, body);

  http.begin(HTTP_TELEMETRY_URL);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  http.end();

  Serial.printf("HTTP telemetry POST status: %d\n", code);
  return code >= 200 && code < 300;
}
