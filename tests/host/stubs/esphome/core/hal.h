#pragma once
#include <cstdint>
// Host test stubs: a settable clock in milliseconds.
inline uint32_t g_millis = 0;
inline uint32_t millis() { return g_millis; }
