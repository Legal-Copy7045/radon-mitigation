#pragma once
// Keeps a ring buffer of interval averages of one sensor (deci-units in int16) and serves them as JSON at
// GET /history.json: {"interval_s":300,"age_s":12,"now":-151.2,"threshold":75,"pa":[...oldest -> newest]}
// (now/threshold null when unknown), and the device page at GET /. RAM only: history is lost on restart.
// With an update entity (the released firmware's http_request update) it also serves GET /firmware.json and takes
// POST /firmware/check and POST /firmware/install, which can only install the release named in the project's
// manifest. Web requests run in the web server's task: they only set flags, and loop() does the work.
#include <atomic>
#include <cmath>
#include <cstdint>
#include <mutex>
#include <string>
#include <vector>

#include "esphome/components/number/number.h"
#include "esphome/components/sensor/sensor.h"
#include "esphome/components/web_server_base/web_server_base.h"
#include "esphome/core/component.h"
#include "esphome/core/hal.h"
#ifdef USE_UPDATE
#include "esphome/components/update/update_entity.h"
#endif

#include "device_page.h"

namespace esphome::radon_history {

class RadonHistory final : public AsyncWebHandler, public Component {
 public:
  explicit RadonHistory(web_server_base::WebServerBase *base) : base_(base) {}
  void set_sensor(sensor::Sensor *s) { this->sensor_ = s; }
  void set_threshold(number::Number *n) { this->threshold_ = n; }
  void set_interval_s(uint32_t s) { this->interval_s_ = s; }
  void set_points(uint16_t n) { this->capacity_ = n; }
#ifdef USE_UPDATE
  void set_update(update::UpdateEntity *u) { this->update_ = u; }
#endif

  void setup() override {
    this->buf_.assign(this->capacity_, 0);
    this->period_start_ms_ = millis();
    this->sensor_->add_on_state_callback([this](float v) {
      if (std::isfinite(v)) {
        this->sum_ += v;
        this->count_++;
      }
    });
#ifdef USE_UPDATE
    if (this->update_ != nullptr) {
      this->update_->add_on_state_callback([this]() { this->snapshot_firmware_(); });
      this->snapshot_firmware_();
    }
#endif
    this->base_->init();
    this->base_->add_handler(this);
  }

  void loop() override {
#ifdef USE_UPDATE
    if (this->update_ != nullptr) {
      if (this->want_check_.exchange(false))
        this->update_->check();
      if (this->want_install_.exchange(false) && this->update_->state == update::UPDATE_STATE_AVAILABLE) {
        this->installing_ = true;
        this->snapshot_firmware_();
        this->update_->perform();  // downloads, checks the MD5, then restarts into the new firmware
      }
    }
#endif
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
    char url_buf[AsyncWebServerRequest::URL_BUF_SIZE];
    auto url = request->url_to(url_buf);
    if (request->method() == HTTP_GET)
      return url == "/history.json" || url == "/" || (this->has_update_() && url == "/firmware.json");
    if (request->method() == HTTP_POST)
      return this->has_update_() && (url == "/firmware/check" || url == "/firmware/install");
    return false;
  }

  void handleRequest(AsyncWebServerRequest *req) override {
    char url_buf[AsyncWebServerRequest::URL_BUF_SIZE];
    auto url = req->url_to(url_buf);
    if (url == "/") {
      req->send(200, "text/html; charset=utf-8", DEVICE_PAGE);
      return;
    }
#ifdef USE_UPDATE
    if (url == "/firmware.json") {
      std::string body;
      {
        std::lock_guard<std::mutex> lock(this->fw_mutex_);
        body = this->fw_json_;
      }
      req->send(200, "application/json", body.c_str());
      return;
    }
    if (url == "/firmware/check") {
      this->want_check_ = true;
      req->send(202, "application/json", "{\"ok\":true}");
      return;
    }
    if (url == "/firmware/install") {
      this->want_install_ = true;
      req->send(202, "application/json", "{\"ok\":true}");
      return;
    }
#endif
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

#ifdef USE_UPDATE
  bool has_update_() const { return this->update_ != nullptr; }
  // Runs in the main loop (setup and the update entity's state callback): the web task only reads the copy.
  void snapshot_firmware_() {
    const auto &info = this->update_->update_info;
    const char *state = "unknown";
    switch (this->update_->state) {
      case update::UPDATE_STATE_NO_UPDATE: state = "current"; break;
      case update::UPDATE_STATE_AVAILABLE: state = "available"; break;
      case update::UPDATE_STATE_INSTALLING: state = "installing"; break;
      default: break;
    }
    if (this->installing_) state = "installing";
    std::string j = "{\"current\":";
    append_json_string_(j, info.current_version);
    j += ",\"latest\":";
    append_json_string_(j, info.latest_version);
    j += ",\"state\":\"";
    j += state;
    j += "\",\"summary\":";
    append_json_string_(j, info.summary);
    j += ",\"release_url\":";
    append_json_string_(j, info.release_url);
    j += ",\"progress\":";
    char num[16];
    snprintf(num, sizeof(num), "%d", info.has_progress ? static_cast<int>(info.progress) : -1);
    j += num;
    j += "}";
    std::lock_guard<std::mutex> lock(this->fw_mutex_);
    this->fw_json_ = std::move(j);
  }
  static void append_json_string_(std::string &out, const std::string &s) {
    out += '"';
    for (char c : s) {
      if (c == '"' || c == '\\') {
        out += '\\';
        out += c;
      } else if (static_cast<unsigned char>(c) >= 0x20) {
        out += c;
      }
    }
    out += '"';
  }
  update::UpdateEntity *update_{nullptr};
  std::mutex fw_mutex_;
  std::string fw_json_{"{\"state\":\"unknown\"}"};
  std::atomic<bool> want_check_{false};
  std::atomic<bool> want_install_{false};
  bool installing_{false};
#else
  bool has_update_() const { return false; }
#endif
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
