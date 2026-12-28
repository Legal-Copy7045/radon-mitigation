"""The device configs keep their safety properties: your own build encrypts the API, needs an OTA password and
reads every credential from secrets.yaml; the installer build carries no secrets; the alarm logic treats weak
suction as a problem; the version is in step with VERSION; the web server can't take firmware uploads."""
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
FW = ROOT / "firmware"


class Loader(yaml.SafeLoader):
    pass


Loader.add_constructor("!secret", lambda loader, node: ("secret", loader.construct_scalar(node)))
Loader.add_constructor("!lambda", lambda loader, node: ("lambda", loader.construct_scalar(node)))
Loader.add_constructor("!include", lambda loader, node: ("include", loader.construct_scalar(node)))


def load(name: str) -> dict:
    return yaml.load((FW / name).read_text(), Loader=Loader)


def test_device_configs_use_the_core():
    for name in ("radon-fan-monitor.yaml", "radon-fan-monitor-factory.yaml"):
        assert load(name)["packages"]["core"] == ("include", "_core.yaml")


def test_credentials_come_from_secrets():
    c = load("radon-fan-monitor.yaml")
    assert c["wifi"]["ssid"][0] == "secret"
    assert c["wifi"]["password"][0] == "secret"
    assert c["wifi"]["ap"]["password"][0] == "secret"


def test_api_is_encrypted_and_ota_needs_a_password():
    c = load("radon-fan-monitor.yaml")
    assert c["api"]["encryption"]["key"][0] == "secret"
    assert all(o["password"][0] == "secret" for o in c["ota"])


def test_example_secrets_cover_every_secret_used():
    used = set()
    for f in FW.glob("*.yaml"):
        used |= set(re.findall(r"!secret (\w+)", f.read_text()))
    example = yaml.safe_load((FW / "secrets.example.yaml").read_text())
    assert used <= set(example)


def test_released_firmware_has_no_secrets_and_updates_itself():
    code = [ln.split("#", 1)[0] for ln in (FW / "radon-fan-monitor-factory.yaml").read_text().splitlines()]
    assert not any("!secret" in ln for ln in code)
    c = load("radon-fan-monitor-factory.yaml")
    assert "dashboard_import" not in c  # no ESPHome Device Builder needed
    assert c["api"]["encryption"] == {}  # Home Assistant sets the key when the device is added
    assert "improv_serial" in c
    # No firmware can be pushed to it over the network: the only OTA platform pulls the released firmware.
    assert [o["platform"] for o in c["ota"]] == ["http_request"]
    assert c["http_request"].get("verify_ssl", True) is True
    (upd,) = c["update"]
    assert upd["platform"] == "http_request"
    assert upd["source"] == "https://radon.suspicious-goose.com/manifest.json"
    assert c["radon_history"]["update_id"] == upd["id"]  # Check and Install on the device page


def _fake_esp_web_tools() -> bytes:
    import io
    import tarfile
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for name, body in (("package/dist/web/install-button.js", b"// button"), ("package/dist/web/chunk.js", b"//"),
                           ("package/README.md", b"not served")):
            info = tarfile.TarInfo(name)
            info.size = len(body)
            tar.addfile(info, io.BytesIO(body))
    return buf.getvalue()


def _installer():
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_installer", ROOT / "scripts/build_installer.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_manifest_offers_the_ota_image_with_its_md5(tmp_path, monkeypatch):
    import hashlib
    import json
    bi = _installer()
    fake = _fake_esp_web_tools()
    monkeypatch.setattr(bi, "ESP_WEB_TOOLS_SHA256", hashlib.sha256(fake).hexdigest())
    (tmp_path / "f.bin").write_bytes(b"factory")
    (tmp_path / "o.bin").write_bytes(b"ota")
    bi.main(str(tmp_path / "f.bin"), str(tmp_path / "o.bin"), str(tmp_path / "site"), esp_web_tools=fake)
    m = json.loads((tmp_path / "site/manifest.json").read_text())
    v = (ROOT / "VERSION").read_text().strip()
    assert m["version"] == v
    assert m["new_install_improv_wait_time"] == 20  # time for the new firmware to start and answer Improv
    (b,) = m["builds"]
    assert b["chipFamily"] == "ESP32-S3"  # what ESPHome's update check matches (ESPHOME_VARIANT)
    assert b["parts"] == [{"path": f"radon-fan-monitor-{v}.factory.bin", "offset": 0}]
    assert b["ota"]["path"] == f"radon-fan-monitor-{v}.ota.bin"
    assert b["ota"]["md5"] == hashlib.md5(b"ota").hexdigest()
    assert (tmp_path / "site" / b["ota"]["path"]).read_bytes() == b"ota"


def test_installer_serves_its_own_checked_copy_of_esp_web_tools(tmp_path):
    import hashlib
    import pytest
    bi = _installer()
    page = (ROOT / "web/installer/index.html").read_text()
    assert '<script type="module" src="esp-web-tools/install-button.js">' in page
    assert "unpkg.com" not in page and "://" not in page.split("<script", 1)[1].split(">", 1)[0]
    fake = _fake_esp_web_tools()
    assert bi.vendor_esp_web_tools(fake, tmp_path, hashlib.sha256(fake).hexdigest()) == 2
    assert sorted(p.name for p in (tmp_path / "esp-web-tools").iterdir()) == ["chunk.js", "install-button.js"]
    with pytest.raises(SystemExit):  # anything but the pinned tarball is refused
        bi.vendor_esp_web_tools(fake, tmp_path / "other")
    assert re.fullmatch(r"[0-9a-f]{64}", bi.ESP_WEB_TOOLS_SHA256)
    assert f'current: "{bi.ESP_WEB_TOOLS_VERSION}"' in (ROOT / ".github/upstreams.yaml").read_text()


def test_released_firmware_has_no_hotspot_and_a_bounded_key_window():
    c = load("radon-fan-monitor-factory.yaml")
    assert "captive_portal" not in c  # it would bring the /update upload page
    assert not (c.get("wifi") or {}).get("ap")  # no open setup hotspot: Wi-Fi is set over USB (Improv)
    assert "web_server" not in [o["platform"] for o in c["ota"]]
    assert c["provisioning"]["timeout"] == "30min"  # the first client can set the API key only this long after start
    # A device that has its key but no Wi-Fi by then restarts (ESPHome would refuse Home Assistant until a restart);
    # without a key it must not, or the window would never close.
    then = c["provisioning"]["on_timeout"][0]["if"]
    assert "get_noise_ctx().has_psk()" in then["condition"]["lambda"] and "else" not in then
    assert any("safe_reboot" in str(a.get("lambda")) for a in then["then"])


def test_released_firmware_sets_up_wifi_on_the_uart_port():
    # Improv uses the logger's port; the UART bridge stays connected through the restart after flashing.
    assert load("radon-fan-monitor-factory.yaml")["logger"]["hardware_uart"] == "UART0"


def test_sensor_fault_makes_suction_and_the_alarm_unknown():
    core = load("_core.yaml")
    raw = next(s for s in core["sensor"] if s.get("id") == "suction_raw")
    assert "if (!std::isnan(x))" in raw["on_value"]["then"][0]["lambda"]  # NaN is not a reading
    feeds = [i for i in core["interval"] if "publish_state(NAN)" in i["then"][0]["lambda"]]
    assert feeds and feeds[0]["interval"] == "1s"  # old readings age out of the 30 s average
    fault = next(b for b in core["binary_sensor"] if b.get("id") == "sensor_fault")
    assert {"binary_sensor.invalidate_state": "vacuum_low"} in fault["on_press"]
    over = next(b for b in core["binary_sensor"] if b.get("id") == "over_range")
    assert "std::fabs" in over["lambda"]  # both ends of the +-500 Pa range


def test_device_history_keeps_gaps_and_firmware_posts_need_the_device_address():
    h = (ROOT / "components/radon_history/radon_history.h").read_text()
    assert "int16_t point = GAP;" in h and '",null" : "null"' in h
    assert h.count("std::lock_guard<std::mutex> lock(this->buf_mutex_);") == 4  # push, restore, save, read
    assert "if (fw_post && !this->addressed_to_device_(req))" in h


def test_web_server_cannot_take_firmware_uploads():
    # radon_history keeps the web server up on the home network; /update must stay limited to the setup hotspot
    # (only the development build has one, with a password).
    assert 'cg.add_define("USE_WEBSERVER_OTA_DISABLED")' in (ROOT / "components/radon_history/__init__.py").read_text()
    assert "web_server:" not in (FW / "_core.yaml").read_text()


def test_vacuum_alarm_treats_weak_suction_as_a_problem():
    sensors = {b["id"]: b for b in load("_core.yaml")["binary_sensor"] if "id" in b}
    lam = sensors["vacuum_low"]["lambda"]
    assert "pa > -id(vacuum_threshold).state" in lam  # working system reads negative
    assert sensors["vacuum_low"]["device_class"] == "problem"


def test_pressure_is_reported_in_pascals():
    raw = next(s for s in load("_core.yaml")["sensor"] if s.get("id") == "suction_raw")
    assert raw["unit_of_measurement"] == "Pa"
    assert {"multiply": 100} in raw["filters"]  # the component publishes hPa


def test_project_version_matches_VERSION():
    assert load("_core.yaml")["esphome"]["project"]["version"] == (ROOT / "VERSION").read_text().strip()


def test_generated_web_files_are_current():
    import subprocess
    import sys
    r = subprocess.run([sys.executable, str(ROOT / "scripts/build_web.py"), "--check"], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout


def test_device_history_survives_restarts_and_power_cuts():
    core = (ROOT / "firmware/_core.yaml").read_text()
    h = (ROOT / "components/radon_history/radon_history.h").read_text()
    assert "time_id: sntp_time" in core and "platform: sntp" in core
    assert "void on_shutdown() override { this->save_(); }" in h   # saved before a restart or update
    assert "nvs_set_blob" in h and "SAVE_EVERY = 6" in h            # and every 30 minutes
    assert "push_locked_(GAP)" in h                                  # the time it was off shows as a gap


def test_firmware_buttons_need_the_device_page_header():
    h = (ROOT / "components/radon_history/radon_history.h").read_text()
    page = (ROOT / "web/device-page.html").read_text()
    assert 'get_header("X-Radon-Action")' in h
    assert '"X-Radon-Action": "1"' in page
    # only the two POSTs are gated: the page's GET /history.json must still work in the released firmware
    assert 'const bool fw_post = url == "/firmware/check" || url == "/firmware/install";' in h
    assert "if (fw_post && !this->addressed_to_device_(req))" in h
    assert 'if (fw_post && !req->get_header("X-Radon-Action").has_value())' in h


def test_saved_history_waits_for_the_clock_and_failed_installs_show():
    h = (ROOT / "components/radon_history/radon_history.h").read_text()
    # new points collect while the clock is unset; the saved history is only given up after 7 days of new points
    assert "if (clock == 0 && this->size_ < this->capacity_)" in h
    assert "saved_.clear();  // the clock never became valid" not in h
    assert 'state = "failed"' in h and 'fw.state === "failed"' in (ROOT / "web/device-page.html").read_text()


def test_live_view_serves_the_one_second_reading_read_only():
    h = (ROOT / "components/radon_history/radon_history.h").read_text()
    core = (ROOT / "firmware/_core.yaml").read_text()
    page = (ROOT / "web/device-page.html").read_text()
    assert "raw_id: suction_raw" in core
    # a GET only, and only when the raw sensor is wired up
    assert '(this->raw_ != nullptr && url == "/live.json")' in h
    assert 'if (request->method() == HTTP_GET)' in h
    # the page polls every second only while Live is on, and never remembers it
    assert 'liveTimer = setInterval(liveLoad, 1000);' in page
    assert 'radon-live' not in page


def test_renamed_device_keeps_its_address_and_update_path():
    s = load("_core.yaml")["substitutions"]
    assert s["friendly_name"] == "Radon airflow monitor"
    assert s["name"] == "radon-fan-monitor"  # its .local address: a change would lose devices in use
    assert load("_core.yaml")["esphome"]["project"]["name"] == "legal-copy7045.radon-fan-monitor"


def test_printed_box_file_is_readable():
    import zipfile
    with zipfile.ZipFile(ROOT / "enclosure" / "radon-airflow-monitor.3mf") as z:
        assert z.testzip() is None
        assert "3D/3dmodel.model" in z.namelist()
