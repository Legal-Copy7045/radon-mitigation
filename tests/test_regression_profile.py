"""The regression profile and CI change groups are well formed (every stage has a prefix, every regex compiles)."""
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]


def load(path: str):
    return yaml.safe_load((ROOT / path).read_text())


def test_every_stage_has_a_prefix_and_unique_keys():
    stages = load("regression/profile.yaml")["stages"]
    prefixes = [s["prefix"] for s in stages.values()]
    assert len(prefixes) == len(set(prefixes))
    for name, spec in stages.items():
        keys = [c["key"] for c in spec.get("commands", [])]
        assert len(keys) == len(set(keys)), name


def test_path_patterns_compile():
    prof = load("regression/profile.yaml")
    changes = load(".github/changes.yaml")
    patterns = prof["material_paths"] + changes["ignore"] + changes["shared"]
    patterns += [p for group in changes["groups"].values() for p in group]
    for p in patterns:
        re.compile(p)


def test_firmware_changes_start_the_firmware_build():
    groups = load(".github/changes.yaml")["groups"]
    assert any(re.search(p, "firmware/radon-fan-monitor.yaml") for p in groups["firmware"])
