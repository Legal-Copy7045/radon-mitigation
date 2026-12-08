#!/usr/bin/env bash
# Validate (default) or compile every ESPHome device config in firmware/ (files named *.yaml, not secrets.yaml, *.example.yaml or
# files starting with "_", which are shared packages). Used by CI's firmware job and the regression's device stage.
#   bash scripts/firmware_check.sh [config|compile]
# Builds use this checkout's components/ (not the published ones on main).
# A placeholder secrets.yaml with made-up values is created when none exists, so CI never needs real secrets.
set -euo pipefail
mode="${1:-config}"
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/firmware"
shopt -s nullglob
configs=()
for f in *.yaml; do
  case "$f" in secrets.yaml | *.example.yaml | _*) ;; *) configs+=("$f") ;; esac
done
if [ ${#configs[@]} -eq 0 ]; then
  echo "No device configs in firmware/ yet."
  exit 0
fi
command -v esphome >/dev/null || { echo "esphome is not installed: pip install -r requirements-firmware.txt"; exit 1; }
made_secrets=0
if [ ! -f secrets.yaml ]; then
  cp secrets.example.yaml secrets.yaml
  made_secrets=1
fi
trap '[ "$made_secrets" = 1 ] && rm -f secrets.yaml' EXIT
for f in "${configs[@]}"; do
  echo "== esphome $mode $f"
  esphome -s radon_components "$root/components" "$mode" "$f"
done
