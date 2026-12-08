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
- Hardware guide (`docs/hardware.md`): parts, wiring (pinout checked against the Sensirion datasheet), plumbing,
  set-up.
- Home Assistant package (`homeassistant/radon_fan_monitor.yaml`): a notification when the vacuum is lost, the sensor
  fails or the device goes offline.
- Releases attach the compiled firmware (factory and OTA images, SHA256SUMS).
- ESPHome firmware check (`scripts/firmware_check.sh`) used by CI and the regression's device stage.
