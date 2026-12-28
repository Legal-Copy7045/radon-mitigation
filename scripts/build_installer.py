#!/usr/bin/env python3
"""Builds the web-installer site for GitHub Pages (the release path runs it; nothing else publishes it):
    python3 scripts/build_installer.py <factory.bin> <ota.bin> <out-dir>
writes <out-dir>/index.html (web/installer/index.html with the version), manifest.json and both firmware images,
named with the version. manifest.json serves two readers: ESP Web Tools (builds[].parts: the factory image for a
fresh board) and the devices' own update check (builds[].ota: the OTA image and its MD5).

ESP Web Tools (the script that writes the board over USB) is served from the site itself, not a CDN: the pinned npm
package is downloaded, checked against ESP_WEB_TOOLS_SHA256 and its dist/web copied to <out-dir>/esp-web-tools/.
To move to a newer version, change both constants (the weekly maintenance run tracks it in .github/upstreams.yaml)."""
import hashlib
import io
import json
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
ESP_WEB_TOOLS_VERSION = "10.5.2"
ESP_WEB_TOOLS_SHA256 = "35681b4f1910a95f51a592ad9701f059ff60d2902ad94df9e1ad7ee59ab6b7ca"  # of the npm tarball


def vendor_esp_web_tools(tarball: bytes, out: Path, sha256: str | None = None) -> int:
    """Checks the npm tarball and copies package/dist/web/* into out/esp-web-tools/. Returns the file count."""
    sha256 = sha256 or ESP_WEB_TOOLS_SHA256
    got = hashlib.sha256(tarball).hexdigest()
    if got != sha256:
        raise SystemExit(f"esp-web-tools tarball sha256 {got} is not the pinned {sha256}")
    dest = out / "esp-web-tools"
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    with tarfile.open(fileobj=io.BytesIO(tarball), mode="r:gz") as tar:
        for m in tar.getmembers():
            path = PurePosixPath(m.name)
            if not m.isfile() or path.parent != PurePosixPath("package/dist/web"):
                continue
            (dest / path.name).write_bytes(tar.extractfile(m).read())
            n += 1
    if not (dest / "install-button.js").is_file():
        raise SystemExit("esp-web-tools tarball has no dist/web/install-button.js")
    return n


def fetch_esp_web_tools() -> bytes:
    url = f"https://registry.npmjs.org/esp-web-tools/-/esp-web-tools-{ESP_WEB_TOOLS_VERSION}.tgz"
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def main(factory: str, ota: str, out: str, esp_web_tools: bytes | None = None) -> int:
    version = (ROOT / "VERSION").read_text().strip()
    site = Path(out)
    site.mkdir(parents=True, exist_ok=True)
    image = f"radon-fan-monitor-{version}.factory.bin"
    shutil.copyfile(factory, site / image)
    ota_image = f"radon-fan-monitor-{version}.ota.bin"
    shutil.copyfile(ota, site / ota_image)
    ota_md5 = hashlib.md5((site / ota_image).read_bytes()).hexdigest()  # what ESPHome's update check verifies
    manifest = {
        "name": "Radon airflow monitor",
        "version": version,
        "home_assistant_domain": "esphome",
        "new_install_prompt_erase": True,
        "new_install_improv_wait_time": 20,  # seconds to wait for the new firmware to start and answer Improv
        "builds": [{
            "chipFamily": "ESP32-S3",
            "parts": [{"path": image, "offset": 0}],
            "ota": {
                "path": ota_image,
                "md5": ota_md5,
                "summary": f"Radon airflow monitor {version}",
                "release_url": f"https://github.com/suspicious-goose/radon-mitigation/releases/tag/v{version}",
            },
        }],
    }
    (site / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    vendor_esp_web_tools(fetch_esp_web_tools() if esp_web_tools is None else esp_web_tools, site)
    page = (ROOT / "web/installer/index.html").read_text().replace("__VERSION__", version)
    (site / "index.html").write_text(page)
    (site / "SHA256SUMS").write_text("".join(
        f"{hashlib.sha256((site / n).read_bytes()).hexdigest()}  {n}\n" for n in (image, ota_image)))
    print(f"site for {version} in {site}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]) if len(sys.argv) == 4 else (print(__doc__) or 2))
