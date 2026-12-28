# Hardware: parts, wiring and installation

## How it works

A radon fan pulls air out from under the slab, so the suction pipe below the fan sits at a lower pressure than the
room. A differential pressure sensor with one port on the pipe and one open to the room reads that difference. A
working system reads a steady negative value (typically -100 to -400 Pa); if the fan stops, fails or the pipe
leaks, it rises towards 0 Pa and the device raises **Vacuum lost**.

## Parts

| Part | Notes |
|---|---|
| ESP32-S3-DevKitC-1 (or any ESP32-S3 board) | Powered over USB-C. |
| Sensirion **SDP810-500Pa** (order number 1-101532-01) | Differential pressure, +-500 Pa, I2C address 0x25, 2.7-5.5 V, two barbed ports (3.5 mm tip, 5.2 mm barb). Four pins at **2.0 mm pitch** (not 2.54 mm): solder wires on, or use a 2.0 mm (JST PH-size) 4-way housing or Sensirion's SDP800 series cap. Use the SDP810-125Pa only if your system reads weaker than about -100 Pa (finer resolution, but it pins at -125 Pa). |
| 4-wire cable, about 30 cm | Sensor to board (keep I2C short; under 1 m). Heat-shrink each soldered pin. |
| Silicone tubing, 1/8" (3-3.5 mm) ID | Pipe tap to the sensor's High port; it stretches over the 5.2 mm barb and seals. Use a step-down connector if your manometer tube is larger. |
| Barbed tap, 1/8" NPT or a 3/16" push-in fitting | Into a hole drilled in the suction pipe below the fan, sealed with silicone. Many systems already have a manometer tap: tee into that. |
| 5 V USB power supply and cable | |
| Small enclosure | Print the [snap-together box](enclosure.md) or use your own. Mount it indoors, away from the fan's exhaust. |

## Wiring

![Wiring: 3V3 to SDP810 pin 2 (VDD), GND to pin 3, GPIO8 to pin 4 (SDA), GPIO9 to pin 1 (SCL), 10 kOhm pull-ups from SDA and SCL to 3V3; plumbing: the + port tubed down to a tap below the fan, the - port open to the room, sensor above the tap](images/wiring.svg)

From the Sensirion SDP8xx-Digital datasheet (Table 1; on the bottom view the pins read SDA, GND, VDD, SCL):

| SDP810 pin | Signal | ESP32-S3 |
|---|---|---|
| 1 | SCL | GPIO9 |
| 2 | VDD | 3V3 |
| 3 | GND | GND |
| 4 | SDA | GPIO8 |

**Pull-ups.** The bare SDP810 has no I2C pull-up resistors, so fit two 10 kOhm resistors (brown-black-orange). They
are **not inline**: the SDA and SCL wires still run straight from the board to the sensor. Each resistor is a side
branch with one leg on the data wire and the other on 3V3:

- one 10 kOhm between **SDA** (GPIO8 / sensor pin 4) and **3V3**;
- one 10 kOhm between **SCL** (GPIO9 / sensor pin 1) and **3V3**.

On a breadboard, give each signal its own 5-hole strip and bridge the 3V3 strip to the SDA and SCL strips with
the resistors (below). When soldering instead, join each resistor where the data wire meets the board or the sensor,
with its other leg on the 3V3 wire.
If your sensor is on a breakout board that already has pull-ups (look for two small resistors marked 103 or 1002
near the I2C pins), skip them.

Other pins can be set in the `substitutions:` at the top of `firmware/_core.yaml`.

### Breadboard view

A 170-point mini breadboard is enough: four 5-hole strips, one each for SDA, 3V3, SCL and GND. The board's wire and
the sensor's wire for each signal go in the same strip, and the two resistors bridge the 3V3 strip to the SDA and
SCL strips.

![Mini breadboard: four strips for SDA, 3V3, SCL and GND; the DevKitC-1's GPIO8, 3V3, GPIO9 and GND and the sensor's SDA, VDD, SCL and GND go into them; a 10 kOhm resistor bridges the 3V3 strip to the SDA strip and another to the SCL strip](images/breadboard.svg)

The board is drawn turned round (USB at the top) so its J1 header faces the breadboard; match pins by the names
printed on your board.

## Plumbing

- **High ("+") port**: tube to the tap in the suction pipe, **below the fan** (on the house side).
- **Low ("-") port**: leave open to the room air (fit a short piece of tube pointing down to keep dust out).
- **Mount the sensor above the tap**, so the tube slopes down from the sensor to the pipe: condensation from the damp
  pipe air then drains back into the pipe instead of into the sensor.
- If the pipe already has a U-tube manometer, don't drill a new hole: cut its tube a few cm from the pipe and fit a
  1/8" barbed tee (outside the pipe), pipe side and manometer side on the straight barbs, the sensor's tube on the
  side barb. The manometer should read the same afterwards; if it drops, a joint leaks.

If the reading is positive with the fan running, the tubes are on the wrong ports: swap them.

## Install and set up

**From the web installer (easiest):**
1. Open the installer page (`https://radon.suspicious-goose.com/`)
   in Chrome or Edge on a computer, plug the board's **UART** USB-C port (labelled COM on some boards, not the one
   labelled USB) into the computer and click *Connect and install*. Enter your Wi-Fi details when asked. If it
   doesn't ask, you're on the other port: move the cable, click *Connect* again and choose *Configure Wi-Fi*. The released firmware has no setup hotspot: to change Wi-Fi later, plug it in over USB and
   run the installer again.
2. Home Assistant discovers the device: add it in the **ESPHome** integration straight away. Home Assistant gives it
   its own API encryption key. A device without a key accepts one only for 30 minutes after it starts, so if you
   miss that window, restart it (unplug it for a moment) and add it then. (A device that has its key but finds no Wi-Fi
   for those 30 minutes restarts by itself and tries again.) Once it has a key, only a client that
   holds that key (your Home Assistant) can change it. If you remove the device from Home Assistant, restart or unplug
   it straight away: until its next start, any client on your network could set a key. No ESPHome Device Builder is needed.
3. Updates: when a new release is out, install it from the device's page (`http://radon-fan-monitor.local/` ->
   Firmware -> Install) or from Home Assistant (the device's **Firmware** update). The device downloads it from the
   project's GitHub Pages site and restarts into it; your Wi-Fi, encryption key, settings and history are kept.
4. The device takes the time from public internet time servers (SNTP, `pool.ntp.org`). It uses it only to place its
   saved history after a restart or power cut; everything else works without it.

**Or build it yourself (development):** copy `firmware/secrets.example.yaml` to `firmware/secrets.yaml`, fill in your Wi-Fi and fresh
secrets (make a new API key with `openssl rand -base64 32`), and flash `firmware/radon-fan-monitor.yaml` once over
USB with `esphome run`. This build always encrypts the API and needs the OTA password; it doesn't update itself
from the releases.

**Then:**
1. With the fan running, note the **Suction** reading for a day, then set **Vacuum alarm threshold** to about half of
   it (e.g. normal -150 Pa -> threshold 75 Pa).
2. Check against the U-tube manometer once (should agree within about 5 Pa), and switch the fan off to see the alarm
   fire after the **Vacuum alarm delay**.
3. Add the dashboard card: [dashboard.md](dashboard.md).

## The LED

It is the white square on the front of the board. The small red light beside it is only power. **If it never lights:**
some copies of the board leave the two small pads marked **RGB** unjoined. Unplug the board and bridge them with a dab
of solder (not the pads marked **IN-OUT**, which are part of the power wiring). The Home Assistant card shows the same
light: [dashboard.md](dashboard.md).

It is always at full brightness, and in the printed box it sits behind the lid's vent slots. It follows the same 30-second average as the device's page, so a change shows within about half a minute.

| LED | Meaning |
|---|---|
| Steady green | Suction is fine |
| Fast red blink (twice a second) | Suction is weaker than the alarm threshold right now. *Vacuum lost* turns on in Home Assistant if it stays that way for the alarm delay |
| Slow amber blink (every 2 seconds) | No reading from the sensor: check the four wires, then restart the device |
