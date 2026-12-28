"""Builds and runs tests/host/history_test.cpp: radon_history's saved-history restore against stub ESPHome headers
(the clock set at once, the clock late after a power cut, a week with no clock, history too old)."""
import shutil
import subprocess
from pathlib import Path

import pytest

HOST = Path(__file__).resolve().parent / "host"


@pytest.mark.skipif(shutil.which("g++") is None, reason="needs g++")
def test_saved_history_is_restored_with_the_time_off_as_a_gap(tmp_path):
    exe = tmp_path / "history_test"
    subprocess.run(["g++", "-std=c++20", "-Wall", "-pthread", "-I", str(HOST / "stubs"), str(HOST / "history_test.cpp"),
                    "-o", str(exe)], check=True)
    out = subprocess.run([str(exe)], check=True, capture_output=True, text=True).stdout
    assert "history host test: ok" in out
