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
| Sensirion **SDP810-500Pa** | Differential pressure, +-500 Pa, I2C address 0x25, 3 % of reading, two barbed ports for 5 mm tubing. Use the SDP810-125Pa only if your system reads weaker than about -100 Pa (finer resolution, but it pins at -125 Pa). |
| 4-wire cable, about 30 cm | Sensor to board (keep I2C short; under 1 m). |
| Silicone tubing, 3/16" (4.8 mm) ID | Pipe tap to the sensor's "+" port. |
| Barbed tap, 1/8" NPT or a 3/16" push-in fitting | Into a hole drilled in the suction pipe below the fan, sealed with silicone. Many systems already have a manometer tap: tee into that. |
| 5 V USB power supply and cable | |
| Small enclosure | Mount it indoors, away from the fan's exhaust. |

## Wiring

| SDP810 pin | ESP32-S3 |
|---|---|
| 1 VDD | 3V3 |
| 2 SCL | GPIO9 |
| 3 GND | GND |
| 4 SDA | GPIO8 |

The SDP810 board has no pull-ups: fit 10 kOhm from SDA and SCL to 3V3 (or use a breakout that has them). Other pins
can be set in the `substitutions:` at the top of `firmware/radon-fan-monitor.yaml`.

## Plumbing

- **"+" port**: tube to the tap in the suction pipe, **below the fan** (on the house side).
- **"-" port**: leave open to the room air (fit a short piece of tube pointing down to keep dust out).
- Run the tube downhill to the sensor or add a small loop, so condensation can't run into the sensor.

If the reading is positive with the fan running, the tubes are on the wrong ports: swap them.

## Install and set up

1. Copy `firmware/secrets.example.yaml` to `firmware/secrets.yaml` and fill in your Wi-Fi and fresh secrets
   (make a new API key with `openssl rand -base64 32`).
2. Flash it once over USB from the ESPHome Device Builder in Home Assistant (or `esphome run firmware/radon-fan-monitor.yaml`);
   later updates go over Wi-Fi.
3. Add the device in Home Assistant (it is discovered automatically).
4. With the fan running, note the **Suction** reading for a day, then set **Vacuum alarm threshold** to about half of
   it (e.g. normal -180 Pa -> threshold 90 Pa).
5. Check against the U-tube manometer once (should agree within about 5 Pa), and switch the fan off to see the alarm
   fire after the **Vacuum alarm delay**.

## The LED

| LED | Meaning |
|---|---|
| Dim green | Vacuum is fine |
| Slow red blink | Vacuum lost |
| Fast amber blink | Sensor fault (no readings) |
