#!/usr/bin/env python3
"""Builds the web-installer site for GitHub Pages (the release path runs it; nothing else publishes it):
    python3 scripts/build_installer.py <factory.bin> <out-dir>
writes <out-dir>/index.html (web/installer/index.html with the version), manifest.json (ESP Web Tools) and the
firmware image, named with the version."""
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main(factory: str, out: str) -> int:
    version = (ROOT / "VERSION").read_text().strip()
    site = Path(out)
    site.mkdir(parents=True, exist_ok=True)
    image = f"radon-fan-monitor-{version}.factory.bin"
    shutil.copyfile(factory, site / image)
    manifest = {
        "name": "Radon fan monitor",
        "version": version,
        "home_assistant_domain": "esphome",
        "new_install_prompt_erase": True,
        "builds": [{"chipFamily": "ESP32-S3", "parts": [{"path": image, "offset": 0}]}],
    }
    (site / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    page = (ROOT / "web/installer/index.html").read_text().replace("__VERSION__", version)
    (site / "index.html").write_text(page)
    digest = hashlib.sha256((site / image).read_bytes()).hexdigest()
    (site / "SHA256SUMS").write_text(f"{digest}  {image}\n")
    print(f"site for {version} in {site}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:3]) if len(sys.argv) == 3 else (print(__doc__) or 2))
