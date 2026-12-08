#!/usr/bin/env python3
"""Builds the web-installer site for GitHub Pages (the release path runs it; nothing else publishes it):
    python3 scripts/build_installer.py <factory.bin> <ota.bin> <out-dir>
writes <out-dir>/index.html (web/installer/index.html with the version), manifest.json and both firmware images,
named with the version. manifest.json serves two readers: ESP Web Tools (builds[].parts: the factory image for a
fresh board) and the devices' own update check (builds[].ota: the OTA image and its MD5)."""
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main(factory: str, ota: str, out: str) -> int:
    version = (ROOT / "VERSION").read_text().strip()
    site = Path(out)
    site.mkdir(parents=True, exist_ok=True)
    image = f"radon-fan-monitor-{version}.factory.bin"
    shutil.copyfile(factory, site / image)
    ota_image = f"radon-fan-monitor-{version}.ota.bin"
    shutil.copyfile(ota, site / ota_image)
    ota_md5 = hashlib.md5((site / ota_image).read_bytes()).hexdigest()  # what ESPHome's update check verifies
    manifest = {
        "name": "Radon fan monitor",
        "version": version,
        "home_assistant_domain": "esphome",
        "new_install_prompt_erase": True,
        "builds": [{
            "chipFamily": "ESP32-S3",
            "parts": [{"path": image, "offset": 0}],
            "ota": {
                "path": ota_image,
                "md5": ota_md5,
                "summary": f"Radon fan monitor {version}",
                "release_url": f"https://github.com/Legal-Copy7045/radon-mitigation/releases/tag/v{version}",
            },
        }],
    }
    (site / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    page = (ROOT / "web/installer/index.html").read_text().replace("__VERSION__", version)
    (site / "index.html").write_text(page)
    (site / "SHA256SUMS").write_text("".join(
        f"{hashlib.sha256((site / n).read_bytes()).hexdigest()}  {n}\n" for n in (image, ota_image)))
    print(f"site for {version} in {site}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]) if len(sys.argv) == 4 else (print(__doc__) or 2))
