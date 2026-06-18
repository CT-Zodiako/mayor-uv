#include "MqttClient.h"
#include <Arduino.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include "../config/station_config.h"
#include "../config/wifi_credentials.h"
#include "../telemetry/TelemetryPayload.h"

static WiFiClientSecure secureWifiClient;
static PubSubClient mqtt(secureWifiClient);

void setupMqtt() {
  // MVP TLS mode for HiveMQ Cloud. For production, replace setInsecure()
  // with the broker CA certificate pinning/validation.
  secureWifiClient.setInsecure();
  mqtt.setBufferSize(4096);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
}

bool ensureMqttConnected() {
  if (mqtt.connected()) {
    mqtt.loop();
    return true;
  }

  String clientId = String(STATION_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  bool connected = strlen(MQTT_USERNAME) > 0
    ? mqtt.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD)
    : mqtt.connect(clientId.c_str());

  Serial.println(connected ? "MQTT connected" : "MQTT connect failed");
  return connected;
}

bool publishTelemetry(JsonDocument& payload) {
  if (!ensureMqttConnected()) {
    return false;
  }

  String body;
  serializeJson(payload, body);
  bool published = mqtt.publish(telemetryTopic(), body.c_str());
  Serial.printf("MQTT telemetry publish %s (%u bytes)\n", published ? "ok" : "failed", body.length());
  return published;
}

bool publishStatus() {
  if (!ensureMqttConnected()) {
    return false;
  }

  StaticJsonDocument<256> status;
  status["stationId"] = STATION_ID;
  status["status"] = "online";
  status["uptimeMs"] = millis();
  status["wifiRssi"] = WiFi.RSSI();
  status["freeHeap"] = ESP.getFreeHeap();

  String body;
  serializeJson(status, body);
  bool published = mqtt.publish(statusTopic(), body.c_str(), true);
  Serial.printf("MQTT status publish %s (%u bytes)\n", published ? "ok" : "failed", body.length());
  return published;
}
