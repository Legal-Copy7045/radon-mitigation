#pragma once
#include <ctime>
namespace esphome::time {
inline long long g_epoch = 0;  // 0 = clock not set
struct ESPTime { bool valid; bool is_valid() const { return valid; } };
struct RealTimeClock {
  ESPTime utcnow() { return ESPTime{g_epoch > 0}; }
  long long timestamp_now() { return g_epoch; }
};
}
