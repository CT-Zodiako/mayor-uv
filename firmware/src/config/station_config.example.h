#pragma once

// Copy this file to station_config.h and adjust per ESP32 station.
#define STATION_ID "uv-station-001"
#define STATION_NAME "Main UV Station"
#define SENSOR_PROFILE "full-weather-uv"
#define STATION_LATITUDE -34.6000
#define STATION_LONGITUDE -58.4000

#define TELEMETRY_INTERVAL_MS 10000
#define STATUS_INTERVAL_MS 30000

#define DHT_PIN 4
// Supported: DHT11 or DHT22. Must match the physically connected sensor.
#define DHT_TYPE DHT22
#define UV_SENSOR_PIN 33
#define LIGHT_SENSOR_PIN 32

#define I2C_SDA_PIN 21
#define I2C_SCL_PIN 22
#define STATION_BME280_ADDRESS 0x76

// GPS module TX should connect to ESP32 RX pin; GPS RX should connect to ESP32 TX pin.
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
