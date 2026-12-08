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
| Small enclosure | Mount it indoors, away from the fan's exhaust. |

## Wiring

From the Sensirion SDP8xx-Digital datasheet (Table 1; on the bottom view the pins read SDA, GND, VDD, SCL):

| SDP810 pin | Signal | ESP32-S3 |
|---|---|---|
| 1 | SCL | GPIO9 |
| 2 | VDD | 3V3 |
| 3 | GND | GND |
| 4 | SDA | GPIO8 |

The SDP810 board has no pull-ups: fit 10 kOhm from SDA and SCL to 3V3 (or use a breakout that has them). Other pins
can be set in the `substitutions:` at the top of `firmware/radon-fan-monitor.yaml`.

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
