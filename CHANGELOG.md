# Changelog

All notable changes to this project. Newest first; format from [Keep a Changelog](https://keepachangelog.com).

## [0.2.3] - 2026-12-28

### Fixed
- The goose in the device page's Firmware box is the real, shaded artwork. 0.2.2 showed the flat, four-color drawing
  made for 3D printing.
- After a power cut with Wi-Fi away for more than 30 minutes, the monitor refused Home Assistant until someone restarted
  it. It now restarts by itself every 30 minutes until Wi-Fi is back.
- When the device refuses Check or Install, the reason stays on the page until the next press. It used to vanish within
  5 seconds.
- The 0.1.8 notes below said the old update address keeps working. It stopped when the GitHub account was renamed: a
  device still on 0.1.7 or older needs one install over USB from the installer page.

## [0.2.2] - 2026-12-28

### Added
- The device page's Firmware box has the suspicious goose peeking over its edge. He steps out if an install has failed.
- The device page has the goose as its browser tab icon, the same one as the installer.

### Changed
- Links to the project use its GitHub account's new name, `suspicious-goose`.

## [0.2.1] - 2026-12-28

### Changed
- The board's status light is easier to notice: every color is at full brightness, low suction blinks red twice a
  second, and no reading now blinks amber slowly. The Home Assistant card's light matches.

## [0.2.0] - 2026-12-27

### Added
- A 3D-printable box that straps to the suction pipe: one plate, no screws, with a clip-in mount for the sensor
  (`enclosure/`, docs/enclosure.md).
- The Home Assistant card shows a copy of the board's status light, in the same colors and blinks (`light: false`
  hides it).

### Changed
- The device is now shown as **Radon airflow monitor** (it was Radon fan monitor) on its page, in the installer and
  docs, and in Home Assistant. Its address (`radon-fan-monitor.local`), firmware file names and update path stay the
  same, and a device already in Home Assistant should keep its entity ids. One added from now on may get ids starting
  `radon_airflow_monitor`: the card and the notification package now work with either.
- The board's status light follows the reading, like the device's own page: it blinks red as soon as suction is weaker
  than the threshold, not after the alarm delay, and amber as soon as there is no reading. Phone alerts still wait.
- The weekly CodeQL scan covers the project's JavaScript too.

### Fixed
- **Vacuum lost** no longer clears after a single good reading: it needs 30 seconds of good readings without a break.
- The device no longer restarts every 15 minutes while Home Assistant is away, which started the alarm delay again.
- The card's graph shows a gap, not a line, while there is no reading.
- Check and Install on the device page say why when the device refuses them.
- After a sensor fault, the page and docs say to restart the device once the wiring is fixed.

### Security
- A client that reads the history very slowly can no longer hold up the device's main loop and make it restart.
- The docs now say to restart or unplug the device after removing it from Home Assistant, and that anyone on the home
  network can install the published update.

## [0.1.8] - 2026-12-27

### Changed
- Firmware updates and the installer have their own address, `radon.suspicious-goose.com`. Nothing about the readings or
  the alarm changes. (Corrected in 0.2.3: the old address no longer works.)

## [0.1.7] - 2026-12-24

### Added
- **Live (1 s)** on the device page: shows the last 5 minutes with the sensor's unsmoothed reading every second,
  labelled by the minute. It's jumpier than the usual reading, which is a 30-second average (the alarm and Home
  Assistant keep using that, every 10 seconds). Picking a range turns Live off, and it is never remembered, so the
  device is only asked every second while someone is watching. The device serves the reading read-only at
  `GET /live.json`.

## [0.1.6] - 2026-12-23

### Added
- A **1 hour** range on the device page, beside 24 hours and 7 days, with the time axis in minutes. It shows the
  device's five-minute averages plus the readings the page fetches every 10 seconds while it is open, so the last
  hour fills in with detail the longer the page stays open. The Home Assistant card already takes `hours: 1`.

## [0.1.5] - 2026-12-23

### Added
- **Zoom to readings** on the device page: fits the history graph to the readings shown, so small changes are
  visible (for example −175 to −160 Pa instead of −200 to 0). The alarm line shows only when it is in range, and
  the alarm zone is still shaded when the readings are in it. Each browser remembers the choice. The Home Assistant
  card takes the same choice as `zoom: true`.

## [0.1.4] - 2026-12-23

### Changed
- A modern look for the device page: a status banner says in words whether the fan is working (green), suction is
  low (red), the reading is positive (amber) or there is no reading (grey), with the reading large beside it. Tiles
  show the alarm line, the 24-hour average and weakest reading, and the firmware version. It works on a phone.
- If the page loses touch with the device for two updates in a row (about 20 seconds), the banner turns grey and
  says it can't reach the monitor, with the time of the last reading, instead of showing the last good state.
- A stopped fan reading just above zero shows as low suction, not as swapped tubes: only a reading more than 10 Pa
  above zero is called positive, on the device page and on the manometer drawing.
- The manometer is redrawn with the same U-tube and compensated scale, in a cleaner style. Its liquid follows the
  banner's colour on the device page. The Home Assistant card uses the new manometer and graph too, and follows the
  dashboard's light or dark theme.
- The history graph shades the alarm zone.

## [0.1.3] - 2026-12-23

### Added
- Units on the device page: show the reading and the history graph in Pa, in WC, mm WC, mbar or psi. The choice is
  remembered by each browser. The Home Assistant card takes the same choice as `unit:`.
- The device keeps its 7-day history through restarts and power cuts: it saves it to flash every 30 minutes and
  before a restart or update, and uses internet time (SNTP, `pool.ntp.org`) to show the time it was off as a gap.
  If the internet is slow to come back after a power cut, new points collect meanwhile and join the saved ones once
  the time is known.

### Fixed
- The Home Assistant card read the suction wrongly when Home Assistant shows it in another unit (psi with US
  units); it now converts back to pascals. The example alert in `homeassistant/radon_fan_monitor.yaml` now names
  the unit Home Assistant shows.
- A firmware install that fails to download or check no longer leaves the device page stuck on "Installing": it
  says it didn't work, and offers Try again.
- The hardware guide said the device accepts a new API key only in its first 30 minutes; that applies to a device
  without a key. Once it has one, only Home Assistant (which holds the key) can change it.

### Security
- The device page's Check for updates and Install now need a header only the page itself sends, so another website
  open on the home network can no longer start a firmware install.
- Built with ESPHome 2026.12.2, which moves the build tool's filelock to 4.3.2 (fixes known vulnerabilities in 4.2.6;
  build machine only, not in the firmware).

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
