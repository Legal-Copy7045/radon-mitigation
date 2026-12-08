# Radon fan monitor

An ESP32-S3 with a low-range differential pressure sensor that watches the suction pipe of a radon mitigation
system, so Home Assistant knows the fan is really holding a sub-slab vacuum and raises an alert when it isn't.

Parts, wiring and set-up: [docs/hardware.md](docs/hardware.md).

## Layout

| Path | What |
|---|---|
| `firmware/` | ESPHome device configs. Copy `secrets.example.yaml` to `secrets.yaml` (git-ignored) for your own values. |
| `homeassistant/` | A Home Assistant package that notifies you when the vacuum is lost. |
| `scripts/firmware_check.sh` | Validates or compiles every device config (used by CI). |
| `tests/` | Unit tests. |
| `regression/` | The regression suite (`python3 regression/run.py check`). |

## Security

No real Wi-Fi credentials, keys or passwords are ever committed: device configs read them from `secrets.yaml`.
