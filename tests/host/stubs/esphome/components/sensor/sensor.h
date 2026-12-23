#pragma once
#include <functional>
namespace esphome::sensor {
struct Sensor {
  float state{0};
  std::function<void(float)> cb;
  bool has_state() const { return true; }
  void add_on_state_callback(std::function<void(float)> f) { cb = f; }
};
}
