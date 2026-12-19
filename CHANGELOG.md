# Changelog

All notable changes to this project. Newest first; format from [Keep a Changelog](https://keepachangelog.com).

## [0.1.2] - 2026-12-19

### Fixed
- The installer never asked for Wi-Fi: the released firmware ran Wi-Fi set-up (Improv) on the board's native USB
  port, which the installer can't reach after flashing. It now runs on the UART port (the USB-to-serial chip,
  labelled UART or COM), which stays connected through the restart. The installer waits up to 20 s for it, and the
  installer page and hardware guide say which port to use.

## [0.1.1] - 2026-12-09

### Added
- Drawn wiring and plumbing diagram (`docs/images/wiring.svg`) in the hardware guide: board header to sensor pins
  with wire colours, the two pull-ups (drawn as branches to 3V3, not inline), and the tube from the + port down to
  the tap below the fan.
- Photo-style breadboard view on a 170-point mini breadboard (`docs/images/breadboard.svg`), and a plain
  explanation of where the pull-ups go.

### Fixed
- The hardware guide now points to `firmware/_core.yaml` for changing the pins (that's where the substitutions are).

## [0.1.0] - 2026-12-08

### Added
- Project set up to the owner's project standard 1.6.4: CI (pull requests, release on a merged version bump, weekly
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
  (`components/radon_history`, RAM only); a period with no readings shows as a gap.
- Firmware split into `_core.yaml` (the device), `radon-fan-monitor.yaml` (your own build with secrets) and
  `radon-fan-monitor-factory.yaml` (the installer build).
- Hardware guide (`docs/hardware.md`): parts, wiring (pinout checked against the Sensirion datasheet), plumbing,
  set-up.
- Home Assistant package (`homeassistant/radon_fan_monitor.yaml`): a notification when the vacuum is lost, the sensor
  fails or the device goes offline.
- Releases attach the compiled firmware (factory and OTA images), the dashboard card and SHA256SUMS.
- ESPHome firmware check (`scripts/firmware_check.sh`) used by CI and the regression's device stage.

### Security (from the full check before release)
- The released firmware has no setup hotspot or upload page: an open hotspot would have let anyone in range upload
  firmware. Wi-Fi is set over USB from the installer page.
- The released firmware accepts a new API key only in the 30 minutes after each start (ESPHome `provisioning`).
- The device page's Check and Install answer only requests addressed to the device's own IP or name (stops
  DNS rebinding).
- The installer page serves its own copy of ESP Web Tools, checked against a pinned hash, instead of loading it
  from a CDN; the release build installs hash-locked Python packages (`requirements-firmware.in` compiled with
  hashes).

### Fixed (from the full check before release)
- A sensor fault now makes Suction and Vacuum lost unknown instead of freezing their last values, and the 30 s
  average restarts from new readings afterwards.
- The device's history stores a gap for a period with no readings, so older points keep their real times; the
  history buffer is shared with the web server under a lock.
- "Suction beyond sensor range" now flags both ends of the range.
