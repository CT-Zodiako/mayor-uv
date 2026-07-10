#include "WifiManager.h"
#include <Arduino.h>
#include <WiFi.h>
#include "../config/wifi_credentials.h"

namespace {
  const unsigned long CONNECTION_TIMEOUT_MS = 15000;
  const unsigned long RETRY_DELAY_MS = 3000;
  const int MAX_RETRIES = 5;

  const char* wifiStatusToString(wl_status_t status) {
    switch (status) {
      case WL_IDLE_STATUS:     return "IDLE";
      case WL_NO_SSID_AVAIL:   return "NO_SSID_AVAIL (SSID not found or wrong)";
      case WL_SCAN_COMPLETED:  return "SCAN_COMPLETED";
      case WL_CONNECTED:       return "CONNECTED";
      case WL_CONNECT_FAILED:  return "CONNECT_FAILED (wrong password or auth issue)";
      case WL_CONNECTION_LOST: return "CONNECTION_LOST";
      case WL_DISCONNECTED:    return "DISCONNECTED";
      default:                 return "UNKNOWN";
    }
  }
}

void connectWifi() {
  WiFi.mode(WIFI_STA);

  Serial.printf("WiFi target SSID: %s\n", WIFI_SSID);

  for (int attempt = 1; attempt <= MAX_RETRIES; ++attempt) {
    Serial.printf("WiFi connection attempt %d/%d...\n", attempt, MAX_RETRIES);

    WiFi.disconnect(true);
    delay(100);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    unsigned long start = millis();
    wl_status_t status = WiFi.status();
    while (status != WL_CONNECTED && millis() - start < CONNECTION_TIMEOUT_MS) {
      delay(500);
      Serial.print(".");
      status = WiFi.status();
    }
    Serial.println();

    if (status == WL_CONNECTED) {
      Serial.printf("WiFi connected. IP: %s\n", WiFi.localIP().toString().c_str());
      return;
    }

    Serial.printf("WiFi connection failed. Status: %s (%d)\n",
                  wifiStatusToString(status), status);

    if (attempt < MAX_RETRIES) {
      Serial.printf("Retrying in %lu ms...\n", RETRY_DELAY_MS);
      delay(RETRY_DELAY_MS);
    }
  }

  Serial.println("WiFi connection failed after all retries. Continuing without network.");
}
