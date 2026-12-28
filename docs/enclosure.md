# Printed enclosure

![The printed box: vents, RADON AIRFLOW MONITOR and the ROOM and PIPE tube labels on the lid, the USB cable leaving the right side under a drip brow](images/enclosure.png)

A box, a snap-on lid and a saddle that straps to a vertical 3 in PVC pipe (3.5 in / 88.9 mm outside diameter). No
screws. About 4.3 x 2.9 x 2.6 in (109 x 74 x 66 mm) with the saddle.

The left side carries `radon.suspicious-goose.com`, the project's web installer.

![Left side of the box with the address running up it in one line](images/enclosure-side.png)

**First test print made; the fit isn't confirmed yet.** The board, cable and breadboard sizes were estimated from photos (about 1 mm either way), and
the snaps were only simulated. Expect small adjustments.

| File | Use |
|---|---|
| [`enclosure/radon-airflow-monitor.3mf`](../enclosure/radon-airflow-monitor.3mf) | Print this: all three parts on one plate for a Bambu Lab P2S. |
| [`enclosure/radon-airflow-monitor.step`](../enclosure/radon-airflow-monitor.step) | For editing in CAD. It also holds stand-ins for the electronics, ties and pipe: don't print those. |

## Print

PLA, 0.2 mm layers, 3 walls, 20% infill, no supports, about 145 g. PLA softens at about 130 °F (55 °C): keep the box
out of hot attics and direct sun, or print it in PETG.

Also needed: two cable ties about 0.3 in (8 mm) wide and at least 15 in (380 mm) long, and one 4 in (100 mm) tie.

**Check first:**
- The pipe measures about 11 in (279 mm) around.
- The USB cable is under 0.27 in (7 mm) thick.
- The ESP32 board is about 28 x 57 mm plus its antenna, and the cable is in the port marked **COM** (or UART).

## Assemble

![Inside the box with the lid off, labeled: the ESP32 board across the top on the two inner walls, the pressure sensor clipped in at the bottom left, the breadboard with its resistors loose at the bottom right, and the USB cable leaving through the right side with a small tie just inside the wall](images/enclosure-inside.png)

The picture calls the breadboard the resistor block. The tubes connect to the two ports at the bottom.

1. Unplug the USB cable. Push both tubes onto the sensor before mounting it.
2. Hold the sensor barbs down, printed face toward you: SENSIRION reads upside down, with its **S on the right**.
   Slide it straight in until both clips click. To remove it, spread the clips above it and pull.
3. Pull the small tie tight round the USB cable just inside where it leaves the box, and plug the cable into the board.
4. Stand the breadboard at the bottom right, plugs up. Lay the board across the two inner walls, USB end to the right,
   pins toward the back, and run the wires behind it in gentle bends. Both sit loose.
5. Hook the lid's bottom tab into the box, swing the top shut and press until both snaps click. To open it, twist a
   coin in the slot at the top middle.
6. Strap the saddle to the pipe with the two large ties, below the fan and above the pipe tap, closed ends of its rails
   up. Leave 4 in (100 mm) clear above it, then lower the box onto the rails. It lifts straight off again.
7. The **S-end** port (High, marked PIPE +) goes to the pipe tap. The **N-end** port (Low, marked ROOM -) stays open to
   the room, pointing down. Let the USB cable dip below the box before it rises, so drips run off.
8. With the fan on, the reading should be negative. If it's positive, swap the tubes.
