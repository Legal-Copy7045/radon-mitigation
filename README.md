# Radon fan monitor

An ESP32-S3 with a low-range differential pressure sensor that watches the suction pipe of a radon mitigation
system, so Home Assistant knows the fan is really holding a sub-slab vacuum and raises an alert when it isn't.

Parts, wiring and set-up: [docs/hardware.md](docs/hardware.md). Install the firmware from the browser with the
[web installer](https://legal-copy7045.github.io/radon-mitigation/). The Home Assistant card and the device's own
page: [docs/dashboard.md](docs/dashboard.md).

## Layout

| Path | What |
|---|---|
| `firmware/` | ESPHome configs: `_core.yaml` (the device), `radon-fan-monitor.yaml` (your own build with `secrets.yaml`), `radon-fan-monitor-factory.yaml` (the web-installer build). |
| `components/radon_history/` | Keeps 7 days of readings on the device and serves the device page. |
| `web/` | Sources of the manometer twin, the HA card, the device page and the installer page (`python3 scripts/build_web.py` regenerates the built files). |
| `homeassistant/` | A notification package, and `www/radon-manometer-card.js`, the dashboard card. |
| `scripts/firmware_check.sh` | Validates or compiles every device config (used by CI). |
| `tests/` | Unit tests. |
| `regression/` | The regression suite (`python3 regression/run.py check`). |

## Security

No real Wi-Fi credentials, keys or passwords are ever committed: device configs read them from `secrets.yaml`.
The released firmware (what the web installer installs) carries no secrets: Home Assistant sets its API encryption
key when you add the device. It updates itself: it checks the project's release manifest on GitHub Pages every 6
hours, and installs a newer release when you press Install on its own page or in Home Assistant, downloading it over
HTTPS (certificate checked) and checking its MD5 against the manifest. It has no network OTA port, so nothing can
push other firmware to it; anyone on your network who opens its page can only install the published release. The
images aren't signed (ESPHome has no image signing), so the release path and this GitHub account are what you trust.
The development build (`radon-fan-monitor.yaml`, flashed by you) encrypts the API with your own key and needs your
OTA password. The device page is read-only apart from Check and Install, and the device never accepts firmware
uploads through its web page except from its own setup hotspot.
