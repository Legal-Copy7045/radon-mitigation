# Changelog

All notable changes to this project. Newest first; format from [Keep a Changelog](https://keepachangelog.com).

## [0.1.0] - 2026-12-08

### Added
- Project set up to the owner's project standard 1.6.3: CI (pull requests, release on a merged version bump, weekly
  full run), privacy guard, secret scanning, CodeQL, Dependabot with auto-merge, and the regression suite.
- Dependency audit (`scripts/audit_deps.py`) that fails on any vulnerability not accepted in
  `regression/accepted.yaml` for one exact package version.
- ESPHome firmware for an ESP32-S3 with a Sensirion SDP810-500Pa: the radon pipe's suction in pascals (30 s
  average), a **Vacuum lost** alarm with an adjustable threshold and delay, sensor-fault and over-range
  detection, and a status LED.
- Web installer on GitHub Pages (ESP Web Tools), published only by the release path: a factory build with no
  secrets that sets up Wi-Fi over USB (Improv); no ESPHome Device Builder needed.
- Self-update: the released firmware checks the Pages manifest every 6 hours and installs a newer release from its
  own page (Firmware: Check, Install) or from Home Assistant's Firmware update entity, over verified HTTPS with an
  MD5 check. It has no network OTA port.
- Manometer twin: a Home Assistant dashboard card (`radon-manometer-card`, installable from HACS) with the history
  from HA's recorder, and a read-only page served by the device itself with 7 days of five-minute averages
  (`components/radon_history`, RAM only). The device's web server takes no firmware uploads except from its
  own setup hotspot.
- Firmware split into `_core.yaml` (the device), `radon-fan-monitor.yaml` (your own build with secrets) and
  `radon-fan-monitor-factory.yaml` (the installer build).
- Hardware guide (`docs/hardware.md`): parts, wiring (pinout checked against the Sensirion datasheet), plumbing,
  set-up.
- Home Assistant package (`homeassistant/radon_fan_monitor.yaml`): a notification when the vacuum is lost, the sensor
  fails or the device goes offline.
- Releases attach the compiled firmware (factory and OTA images), the dashboard card and SHA256SUMS.
- ESPHome firmware check (`scripts/firmware_check.sh`) used by CI and the regression's device stage.
