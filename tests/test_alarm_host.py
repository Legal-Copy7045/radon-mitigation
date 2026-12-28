"""Compiles the Vacuum lost lambda from firmware/_core.yaml against stubs and runs it through time."""
import shutil
import subprocess

import pytest
from test_firmware_config import load

HARNESS = r"""
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <optional>
struct F { float state; };
struct B { bool state; };
F suction{-150}, vacuum_threshold{75}, alarm_delay_min{5};
B sensor_fault{false};
uint32_t g_ms = 4294000000u;  // the clock wraps during the test
uint32_t millis() { return g_ms; }
#define id(x) x
std::optional<bool> alarm_lambda() {
@LAMBDA@
}
std::optional<bool> state;  // what Home Assistant sees
void run(float pa, int seconds) {
  suction.state = pa;
  for (int i = 0; i < seconds; i++) {
    g_ms += 1000;
    if (auto v = alarm_lambda()) state = v;
  }
}
int main() {
  run(-150, 40);  assert(state == false);              // good for 30 s: OK
  run(-10, 290);  assert(state == false);              // weak, but not for the whole delay
  run(-150, 10);  run(-10, 290); assert(state == false);  // a good reading starts the delay again
  run(-10, 20);   assert(state == true);               // weak for 5 minutes: alarm
  for (int i = 0; i < 20; i++) {                       // single good readings don't clear it
    run(-150, 10); assert(state == true);
    run(-10, 50);  assert(state == true);
  }
  run(NAN, 20);   assert(state == true);               // no reading isn't a good reading
  run(-150, 40);  assert(state == false);              // good for 30 s: cleared
  sensor_fault.state = true; state.reset(); run(-10, 600); assert(!state);  // unknown during a fault
  sensor_fault.state = false; run(-10, 290); assert(!state);
  run(-10, 20);   assert(state == true);               // the delay starts again after the fault
  std::puts("alarm host test: ok");
}
"""


@pytest.mark.skipif(shutil.which("g++") is None, reason="needs g++")
def test_vacuum_alarm_holds_through_single_good_readings(tmp_path):
    alarm = next(b for b in load("_core.yaml")["binary_sensor"] if b.get("id") == "vacuum_low")
    assert "filters" not in alarm  # both waits are in the lambda
    (tmp_path / "a.cpp").write_text(HARNESS.replace("@LAMBDA@", alarm["lambda"]))
    subprocess.run(["g++", "-std=c++20", "-Wall", str(tmp_path / "a.cpp"), "-o", str(tmp_path / "a")], check=True)
    assert "alarm host test: ok" in subprocess.run([str(tmp_path / "a")], check=True, capture_output=True, text=True).stdout


LED_HARNESS = r"""
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
struct F { float state; };
struct B { bool state; };
struct Call {
  bool on; float r = 0, g = 0, bright = 0;
  Call &set_rgb(float a, float b, float) { r = a; g = b; return *this; }
  Call &set_brightness(float a) { bright = a; return *this; }
  Call &set_transition_length(int) { return *this; }
  void perform();
};
Call last{false};
void Call::perform() { last = *this; }
struct L { Call turn_on() { return {true}; } Call turn_off() { return {false}; } };
F suction{-150}, vacuum_threshold{75};
B sensor_fault{false}, vacuum_low{false};
L status_light;
#define id(x) x
void led() {
@LAMBDA@
}
struct Seen { int on = 0, changes = 0; float r = 0, g = 0; };
Seen watch() {  // 4 seconds
  Seen s; bool was = false;
  for (int i = 0; i < 16; i++) {
    led();
    if (i && last.on != was) s.changes++;
    was = last.on;
    if (last.on) { assert(last.bright == 1); s.on++; s.r = last.r; s.g = last.g; }
  }
  return s;
}
int main() {
  Seen s = watch(); assert(s.on == 16 && s.r == 0 && s.g > 0);             // fine: steady green
  suction.state = -0.4; s = watch(); assert(s.on == 8 && s.changes == 15 && s.r == 1 && s.g == 0);  // low: fast red, no wait
  suction.state = 3; s = watch(); assert(s.r == 1 && s.g == 0);            // swapped tubes are not green either
  suction.state = -150; vacuum_low.state = true; s = watch(); assert(s.on == 16 && s.r == 0);  // follows the reading
  suction.state = NAN; s = watch(); assert(s.on == 8 && s.changes <= 4 && s.r == 1 && s.g > 0);  // none: slow amber
  suction.state = -150; sensor_fault.state = true; s = watch(); assert(s.changes <= 4 && s.g > 0);
  std::puts("led host test: ok");
}
"""


@pytest.mark.skipif(shutil.which("g++") is None, reason="needs g++")
def test_status_light_follows_the_reading_like_the_device_page(tmp_path):
    (led,) = [i["then"][0]["lambda"] for i in load("_core.yaml")["interval"] if "status_light" in i["then"][0]["lambda"]]
    (tmp_path / "l.cpp").write_text(LED_HARNESS.replace("@LAMBDA@", led))
    subprocess.run(["g++", "-std=c++20", "-Wall", str(tmp_path / "l.cpp"), "-o", str(tmp_path / "l")], check=True)
    assert "led host test: ok" in subprocess.run([str(tmp_path / "l")], check=True, capture_output=True, text=True).stdout


def test_device_does_not_restart_when_home_assistant_is_away():
    assert load("_core.yaml")["api"]["reboot_timeout"] == "0s"
