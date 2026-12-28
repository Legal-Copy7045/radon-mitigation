# Seeing the readings: the Home Assistant card and the device page

## Home Assistant card (everyday use)

A manometer twin of your radon system's suction, with its history from Home Assistant's recorder.

**Install with HACS** (Home Assistant's community store):
1. HACS -> the three-dot menu -> *Custom repositories*: add `https://github.com/Legal-Copy7045/radon-mitigation`,
   type **Dashboard**.
2. Find *Radon manometer card* in HACS and download it. HACS adds the dashboard resource for you.

**Or by hand:** download `radon-manometer-card.js` from the latest
[release](https://github.com/Legal-Copy7045/radon-mitigation/releases), put it in `/config/www/`, then add it under
Settings -> Dashboards -> three-dot menu -> *Resources* as `/local/radon-manometer-card.js` (JavaScript module).

**Add the card** (Edit dashboard -> Add card -> *Radon manometer*, or as YAML):

```yaml
type: custom:radon-manometer-card
entity: sensor.radon_fan_monitor_suction                          # default
threshold_entity: number.radon_fan_monitor_vacuum_alarm_threshold   # default: draws the alarm line
hours: 24                                                         # how much history to show
unit: pa                                                          # pa, inwc, mmwc, mbar or psi
zoom: false                                                       # true: fit the graph to the readings
light: true                                                       # a copy of the board's status light
title: Radon system suction
```

The defaults are the entity ids of a device added to Home Assistant before version 0.2.0, which keeps them. A device
added since is named *Radon airflow monitor*, so its ids may start with `radon_airflow_monitor`: the card uses
those when the defaults don't exist, and the notification package listens for both.

**The light** copies the one on the board: steady green when suction is fine, slow red blink for vacuum lost, fast amber
blink for a sensor fault. It is grey while the monitor is offline or starting. It uses the device's *Vacuum lost* and
*Pressure sensor fault* sensors, found from `entity` (`sensor.<device>_suction`); if yours have other names, set
`alarm_entity` and `fault_entity`. Without both, the light isn't shown.

The left column is the pipe side: suction pulls it up, and the scale reads the whole value in inches of water, like
an Easy-Read manometer. The red dashed line is the alarm threshold.

## Device page (when Home Assistant is down)

Open `http://radon-fan-monitor.local/` (or the device's IP address) on your home network. It shows the same
manometer and the last 7 days of five-minute averages. The device saves them every 30 minutes and before a restart
or update, so they survive restarts and power cuts (a power cut can lose up to the last 30 minutes; the time it was
off shows as a gap; placing the saved history needs internet time). Pick **1 hour**, **24 hours** or **7 days** (the 1-hour view adds the readings the page fetches every 10 seconds
while it is open), or **Live (1 s)** for the last 5 minutes with the unsmoothed reading every second (jumpier;
the alarm and Home Assistant use the 30-second average). Choose **Units** to show the reading and graph
in Pa, in WC, mm WC, mbar or psi, and **Zoom to readings** to fit the graph to the readings so small changes show
(the alarm line then shows only when it is in range); each browser remembers both choices. A gap in the chart is a time when the sensor gave no readings. The page changes no settings;
in the released firmware its Firmware section can check for and install the published release, nothing else. The
raw numbers are at `/history.json`, and the latest one-second reading at `/live.json`.
