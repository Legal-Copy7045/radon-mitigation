#pragma once
// Keeps a ring buffer of interval averages of one sensor (deci-units in int16) and serves them as JSON at
// GET /history.json: {"interval_s":300,"age_s":12,"now":-151.2,"threshold":75,"pa":[...oldest -> newest]}
// (now/threshold null when unknown), and the device page at GET /. RAM only: history is lost on restart.
#include <cmath>
#include <cstdint>
#include <vector>

#include "esphome/components/number/number.h"
#include "esphome/components/sensor/sensor.h"
#include "esphome/components/web_server_base/web_server_base.h"
#include "esphome/core/component.h"
#include "esphome/core/hal.h"

#include "device_page.h"

namespace esphome::radon_history {

class RadonHistory final : public AsyncWebHandler, public Component {
 public:
  explicit RadonHistory(web_server_base::WebServerBase *base) : base_(base) {}
  void set_sensor(sensor::Sensor *s) { this->sensor_ = s; }
  void set_threshold(number::Number *n) { this->threshold_ = n; }
  void set_interval_s(uint32_t s) { this->interval_s_ = s; }
  void set_points(uint16_t n) { this->capacity_ = n; }

  void setup() override {
    this->buf_.assign(this->capacity_, 0);
    this->period_start_ms_ = millis();
    this->sensor_->add_on_state_callback([this](float v) {
      if (std::isfinite(v)) {
        this->sum_ += v;
        this->count_++;
      }
    });
    this->base_->init();
    this->base_->add_handler(this);
  }

  void loop() override {
    const uint32_t now = millis();
    if (now - this->period_start_ms_ < this->interval_s_ * 1000UL)
      return;
    this->period_start_ms_ += this->interval_s_ * 1000UL;
    if (this->count_ == 0)
      return;  // no readings this period (sensor fault): leave a gap rather than invent a value
    float avg = this->sum_ / this->count_;
    this->sum_ = 0;
    this->count_ = 0;
    float deci = std::round(avg * 10.0f);
    if (deci > 32767.0f) deci = 32767.0f;
    if (deci < -32767.0f) deci = -32767.0f;
    this->buf_[this->head_] = static_cast<int16_t>(deci);
    this->head_ = (this->head_ + 1) % this->capacity_;
    if (this->size_ < this->capacity_)
      this->size_++;
    this->last_push_ms_ = now;
  }

  bool canHandle(AsyncWebServerRequest *request) const override {
    if (request->method() != HTTP_GET)
      return false;
    char url_buf[AsyncWebServerRequest::URL_BUF_SIZE];
    auto url = request->url_to(url_buf);
    return url == "/history.json" || url == "/";
  }

  void handleRequest(AsyncWebServerRequest *req) override {
    char url_buf[AsyncWebServerRequest::URL_BUF_SIZE];
    if (req->url_to(url_buf) == "/") {
      req->send(200, "text/html; charset=utf-8", DEVICE_PAGE);
      return;
    }
    AsyncResponseStream *stream = req->beginResponseStream("application/json");
    const uint32_t age = this->size_ ? (millis() - this->last_push_ms_) / 1000UL : 0;
    stream->printf("{\"interval_s\":%u,\"age_s\":%u,\"now\":", (unsigned) this->interval_s_, (unsigned) age);
    this->print_value_(stream, this->sensor_->has_state() ? this->sensor_->state : NAN);
    stream->print(",\"threshold\":");
    this->print_value_(stream, this->threshold_ != nullptr && this->threshold_->has_state() ? this->threshold_->state : NAN);
    stream->print(",\"pa\":[");
    const uint16_t start = (this->head_ + this->capacity_ - this->size_) % this->capacity_;
    for (uint16_t i = 0; i < this->size_; i++) {
      const int d = this->buf_[(start + i) % this->capacity_];
      const int a = d < 0 ? -d : d;
      stream->printf("%s%s%d.%d", i ? "," : "", d < 0 ? "-" : "", a / 10, a % 10);
    }
    stream->print("]}");
    req->send(stream);
  }

  float get_setup_priority() const override { return setup_priority::WIFI - 1.0f; }

 protected:
  static void print_value_(AsyncResponseStream *stream, float v) {
    if (!std::isfinite(v)) {
      stream->print("null");
      return;
    }
    const int d = static_cast<int>(std::lround(v * 10.0f));
    const int a = d < 0 ? -d : d;
    stream->printf("%s%d.%d", d < 0 ? "-" : "", a / 10, a % 10);
  }

  web_server_base::WebServerBase *base_;
  sensor::Sensor *sensor_{nullptr};
  number::Number *threshold_{nullptr};
  uint32_t interval_s_{300};
  uint16_t capacity_{2016};
  std::vector<int16_t> buf_;
  uint16_t head_{0};
  uint16_t size_{0};
  float sum_{0};
  uint32_t count_{0};
  uint32_t period_start_ms_{0};
  uint32_t last_push_ms_{0};
};

}  // namespace esphome::radon_history
