#pragma once

#include <ArduinoJson.h>

void setupMqtt();
bool ensureMqttConnected();
bool publishTelemetry(JsonDocument& payload);
bool publishStatus();
