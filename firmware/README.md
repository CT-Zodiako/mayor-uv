# Firmware scaffold

PlatformIO ESP32 scaffold for the UV Station MVP.

## Setup

1. Copy `src/config/wifi_credentials.example.h` to `src/config/wifi_credentials.h`.
2. Copy `src/config/station_config.example.h` to `src/config/station_config.h` or edit the development defaults.
3. Replace placeholder WiFi, HiveMQ, backend URL, and station values locally.
4. Build/upload:

```bash
cd firmware
pio run
pio run --target upload
```

Do not commit real WiFi, HiveMQ, or backend credentials.
