# CLAUDE.md (radon-mitigation)

ESP32-S3 + differential pressure sensor that reports the radon system's sub-slab vacuum to Home Assistant (ESPHome).
Follows the owner's project standard (`.github/standard.yaml`; full text in `~/.claude/standards/STANDARD.md`).

- Public repository: no names, addresses, hostnames, device IDs, MAC addresses or credentials. Made-up values only.
  Real secrets live only in the git-ignored `firmware/secrets.yaml`.
- Every merge to main bumps `VERSION` and adds a `CHANGELOG.md` section; the merged bump is the release.
- Open PRs as drafts; mark ready after `python3 regression/run.py check` passes (and `/full-check` when
  `python3 regression/run.py full-check-due` says so).
- Firmware: `pip install -r requirements-firmware.txt`, then `bash scripts/firmware_check.sh [config|compile]`.
- Pressure is in pascals; a working system reads negative (suction). Keep that sign convention everywhere.
