#pragma once
#include <string>
namespace esphome {
struct StubApp { std::string get_name() const { return "radon-fan-monitor"; } };
inline StubApp App;
}  // namespace esphome
