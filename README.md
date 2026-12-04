# Mayor UV

A UV and weather monitoring system for the Institución Universitaria Colegio Mayor del Cauca. ESP32 stations send their readings to a Raspberry Pi, which stores them locally, shows a live dashboard on its own screen and publishes that dashboard on the internet. **The Pi keeps working without internet:** collection, storage and the screen are all local.

- **Public dashboard:** <https://mayoruv.tail04adb8.ts.net> (read-only)
- **Full architecture:** [`mayor-uv-backend/deploy/pi/ARCHITECTURE.md`](mayor-uv-backend/deploy/pi/ARCHITECTURE.md)

## How it works

```mermaid
flowchart LR
  subgraph ST["ESP32 station"]
    sen["Sensors: DHT22, BMP280, ML8511, TEMT6000, GPS"]
    fw["Firmware: MQTT over TLS client"]
    sen --> fw
  end

  subgraph PI["Raspberry Pi 3B+ uvmayor"]
    ap["Wi-Fi AP mayoruv-estaciones, 192.168.50.1"]
    mq["Mosquitto, TLS 8883"]
    be["NestJS backend"]
    db[("SQLite")]
    caddy["Caddy"]
    kiosk["Kiosk screen, HDMI"]
    ts["Tailscale"]
    ap --> mq
    mq --> be
    be --> db
    caddy --> kiosk
    kiosk -->|"local API"| be
    ts -->|"Funnel, reads only"| caddy
    caddy -->|"read-only /api, live socket"| be
  end

  fw -->|"Wi-Fi WPA2"| ap
  pub["Public browser"] -->|"HTTPS"| fun["https://mayoruv.tail04adb8.ts.net"]
  fun --> ts
  admin["Administrator"] -->|"Tailscale SSH"| ts
  be -.->|"optional backup, currently off"| fs["Firestore"]
```

The data path in one breath:

- A station reads its sensors and publishes a JSON reading **every ~10 s** over MQTT with TLS (port 8883) to the Pi's own Wi-Fi network `mayoruv-estaciones`. That network has no internet.
- Each station has its own MQTT user and can publish only under its own topic. The backend also drops readings whose station id does not match the topic.
- The backend sends **every reading live** to the dashboards and keeps the latest one in memory.
- Readings are grouped into **10-minute windows**, and only those windows are stored in SQLite on the Pi.
- The Pi's screen reads the API on loopback, so it works offline. The internet sees the same dashboard through Tailscale Funnel, with a **read-only public API**.
- **Writes happen only on the Pi itself.** Public writes are refused twice: by Caddy (405) and by the backend write guard. The Firestore backup of the windows exists but is turned off.

## Repositories

`firmware/`, `frontend/` and `mayor-uv-backend/` are separate git repositories nested inside this umbrella repository (the umbrella ignores them).

| Path | Repository | Contains | Main doc |
|------|------------|----------|----------|
| `.` | `CT-Zodiako/mayor-uv` | Feature/decision log (`odd/`), earlier specs (`openspec/`), state-of-the-art review (`revision estadodel arte/`), station 02 data exports (`station02_*.csv`) | this file |
| `mayor-uv-backend/` | `CT-Zodiako/mayor-uv-backend` | NestJS backend (MQTT ingestion, windows, SQLite, REST + socket.io) and the Raspberry Pi deployment (`deploy/pi/`) | [`mayor-uv-backend/README.md`](mayor-uv-backend/README.md) |
| `firmware/` | `CT-Zodiako/mayor-uv-firmware` | ESP32 station firmware (PlatformIO) and the remote flash scripts | [`firmware/README.md`](firmware/README.md) |
| `frontend/` | `CT-Zodiako/mayor-uv-frontend` | Angular dashboard, with builds for the Pi screen (kiosk) and the public site (funnel) | [`frontend/README.md`](frontend/README.md) |

## Documentation map

| Question | Document |
|----------|----------|
| How does the whole system work? | [`mayor-uv-backend/deploy/pi/ARCHITECTURE.md`](mayor-uv-backend/deploy/pi/ARCHITECTURE.md) |
| How do I build a Pi from scratch? | [`mayor-uv-backend/deploy/pi/README.md`](mayor-uv-backend/deploy/pi/README.md) |
| How do I configure or flash a station? | [`firmware/README.md`](firmware/README.md) |
| How do I build the dashboard? | [`frontend/README.md`](frontend/README.md) |
| How do I run the backend locally? | [`mayor-uv-backend/README.md`](mayor-uv-backend/README.md) |
| What was decided and why, with evidence? | [`odd/tasks/mayor-uv-edge-pi.md`](odd/tasks/mayor-uv-edge-pi.md) |
| Earlier specifications | [`openspec/`](openspec/) |

## Current status

| Area | State |
|------|-------|
| Station 01 → Pi (Wi-Fi AP, MQTT TLS, backend, SQLite) | **Live** |
| Dashboard on the Pi's screen (kiosk) | **Live**, starts at boot, works offline |
| Public dashboard via Tailscale Funnel | **Live** at <https://mayoruv.tail04adb8.ts.net> |
| Admin access from any network (Tailscale SSH) | **Live** |
| Remote flashing of the ESP32 through the Pi | **Live** |
| ML8511 UV sensor | **Open:** reports `disconnected`, wiring suspected, so there is no UV data yet |
| Station location | **Open:** the GPS has a fix and the exact coordinates are public; keep, round or hide is the owner's decision |
| DS3231 real-time clock | **Not yet:** not detected; after a power-up without internet the clock is wrong until NTP syncs |
| Cloudflare Tunnel (custom domain + WAF) | **Not deployed:** designed as the alternative to Funnel |
| Firestore backup | **Off:** implemented, never run against real Firestore |
| Station 02 | **Not provisioned:** listed on the dashboard (offline), no MQTT user or hardware |
| Railway / Firebase Hosting decommission (T6) | **Pending:** needs the owner's authorization |

The full list of limitations and follow-ups is in [ARCHITECTURE.md §11](mayor-uv-backend/deploy/pi/ARCHITECTURE.md#11-known-limitations-and-follow-ups).

## Quick operations

SSH and remote flashing need the admin's Mac on the tailnet with its authorized SSH key.

| Task | How |
|------|-----|
| Open the public dashboard | <https://mayoruv.tail04adb8.ts.net> |
| SSH into the Pi | `ssh uvmayor@mayoruv` |
| Build and flash the station, then watch it for 60 s | `cd firmware && scripts/flash-via-pi.sh --monitor=60` ([details](firmware/README.md#flash-and-monitor-through-the-pi-remote)) |
| Shut the Pi down safely (avoids microSD/SQLite damage) | `ssh uvmayor@mayoruv sudo poweroff` |

Everything else (deploys, certificates, MQTT users, backups) is in the [Pi guide](mayor-uv-backend/deploy/pi/README.md).

## Security

Only the dashboard is public: the web app, the read-only API under `/api` and the live socket. Writes from the internet are refused by Caddy and by the backend. The MQTT broker, SSH, the backend port, the SQLite database and the configuration in `/etc/mayor-uv` are never exposed to the internet; SSH is reachable only over the tailnet and the stations' Wi-Fi, with key authentication. Secrets never go into git: on the Pi they live in root-only files under `/etc/mayor-uv` and the Mosquitto directories, the CA private key stays on the admin's Mac, and the station credentials sit in git-ignored local headers in `firmware/`. Details: [ARCHITECTURE.md §8](mayor-uv-backend/deploy/pi/ARCHITECTURE.md#8-security-model).
