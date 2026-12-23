#pragma once
#include <vector>
namespace esphome::network {
constexpr int IP_ADDRESS_BUFFER_SIZE = 40;
struct IPAddress { bool is_set() const { return false; } const char *str_to(char *b) const { return b; } };
}
