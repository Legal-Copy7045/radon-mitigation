"""The device config keeps its safety properties: encrypted API, OTA password, secrets only from secrets.yaml,
negative-suction alarm logic, and the version in step with VERSION."""
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "firmware" / "radon-fan-monitor.yaml"


class Loader(yaml.SafeLoader):
    pass


Loader.add_constructor("!secret", lambda loader, node: ("secret", loader.construct_scalar(node)))
Loader.add_constructor("!lambda", lambda loader, node: ("lambda", loader.construct_scalar(node)))


def config() -> dict:
    return yaml.load(CONFIG.read_text(), Loader=Loader)


def test_credentials_come_from_secrets():
    c = config()
    assert c["wifi"]["ssid"][0] == "secret"
    assert c["wifi"]["password"][0] == "secret"
    assert c["wifi"]["ap"]["password"][0] == "secret"


def test_api_is_encrypted_and_ota_needs_a_password():
    c = config()
    assert c["api"]["encryption"]["key"][0] == "secret"
    assert all(o["password"][0] == "secret" for o in c["ota"])


def test_example_secrets_cover_every_secret_used():
    used = set(re.findall(r"!secret (\w+)", CONFIG.read_text()))
    example = yaml.safe_load((ROOT / "firmware" / "secrets.example.yaml").read_text())
    assert used <= set(example)


def test_vacuum_alarm_treats_weak_suction_as_a_problem():
    sensors = {b["id"]: b for b in config()["binary_sensor"] if "id" in b}
    lam = sensors["vacuum_low"]["lambda"]
    assert "pa > -id(vacuum_threshold).state" in lam  # working system reads negative
    assert sensors["vacuum_low"]["device_class"] == "problem"


def test_pressure_is_reported_in_pascals():
    raw = next(s for s in config()["sensor"] if s.get("id") == "suction_raw")
    assert raw["unit_of_measurement"] == "Pa"
    assert {"multiply": 100} in raw["filters"]  # the component publishes hPa


def test_project_version_matches_VERSION():
    assert config()["esphome"]["project"]["version"] == (ROOT / "VERSION").read_text().strip()
