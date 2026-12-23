#pragma once
namespace esphome::number { struct Number { float state{50}; bool has_state() const { return true; } }; }
