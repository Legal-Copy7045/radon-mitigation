#pragma once
// Keeps a ring buffer of interval averages of one sensor (deci-units in int16) and serves them as JSON at
// GET /history.json: {"interval_s":300,"age_s":12,"now":-151.2,"threshold":75,"pa":[...oldest -> newest]}
// (now/threshold null when unknown; a pa entry is null for a period with no readings, so every entry is exactly one
// interval after the one before), and the device page at GET /. With raw_id it also serves GET /live.json:
// {"pa":-150.3} (the latest one-second reading, unsmoothed; null when unknown), for the page's Live view. With a clock (time_id) the history is also saved to
// flash every 30 minutes and before a restart, and put back after a restart or power cut with the time it was off
// shown as a gap; without a clock it is RAM only.
// With an update entity (the released firmware's http_request update) it also serves GET /firmware.json and takes
// POST /firmware/check and POST /firmware/install, which can only install the release named in the project's
// manifest; those two answer only requests addressed to the device itself (its IP or <name>.local), which stops a
// DNS-rebinding page from pressing them, and only requests that carry the device page's X-Radon-Action header, which
// another site's page cannot send without a CORS preflight the device never allows. Web requests run in the web server's task: the POSTs only set flags, and
// loop() does the work; the history buffer is shared under a mutex.
#include <algorithm>
#include <atomic>
#include <cctype>
#include <climits>
#include <cstring>
#include <cmath>
#include <cstdint>
#include <mutex>
#include <string>
#include <vector>

#include "esphome/components/network/ip_address.h"
#include "esphome/components/network/util.h"
#include "esphome/components/number/number.h"
#include "esphome/components/sensor/sensor.h"
#include "esphome/components/web_server_base/web_server_base.h"
#include "esphome/core/application.h"
#include "esphome/core/component.h"
#include "esphome/core/hal.h"
#ifdef USE_UPDATE
#include "esphome/components/update/update_entity.h"
#endif
#ifdef USE_TIME
#include "esphome/components/time/real_time_clock.h"
#endif
#ifdef USE_ESP32
#include <nvs.h>
#endif

#include "device_page.h"

namespace esphome::radon_history {

class RadonHistory final : public AsyncWebHandler, public Component {
 public:
  explicit RadonHistory(web_server_base::WebServerBase *base) : base_(base) {}
  void set_sensor(sensor::Sensor *s) { this->sensor_ = s; }
  void set_threshold(number::Number *n) { this->threshold_ = n; }
  void set_raw(sensor::Sensor *s) { this->raw_ = s; }
  void set_interval_s(uint32_t s) { this->interval_s_ = s; }
  void set_points(uint16_t n) { this->capacity_ = n; }
#ifdef USE_UPDATE
  void set_update(update::UpdateEntity *u) { this->update_ = u; }
#endif
#ifdef USE_TIME
  void set_time(time::RealTimeClock *t) { this->time_ = t; }
#endif

  void setup() override {
    this->buf_.assign(this->capacity_, GAP);
    this->load_saved_();
    this->period_start_ms_ = millis();
    this->sensor_->add_on_state_callback([this](float v) {
      if (std::isfinite(v)) {
        this->sum_ += v;
        this->count_++;
      }
    });
#ifdef USE_UPDATE
    if (this->update_ != nullptr) {
      this->update_->add_on_state_callback([this]() {
        // perform() only starts the install; a failed download or check puts the entity back to AVAILABLE.
        if (this->installing_ && this->update_->state == update::UPDATE_STATE_INSTALLING)
          this->install_started_ = true;
        else if (this->installing_ && this->install_started_) {
          this->installing_ = false;
          this->install_started_ = false;
          this->install_failed_ = true;
          this->failed_version_ = this->update_->update_info.latest_version;
        }
        this->snapshot_firmware_();
      });
      this->snapshot_firmware_();
    }
#endif
    this->base_->init();
    this->base_->add_handler(this);
  }

  void loop() override {
#ifdef USE_UPDATE
    if (this->update_ != nullptr) {
      if (this->want_check_.exchange(false)) {
        this->install_failed_ = false;  // a new check starts afresh (it may publish nothing if the fetch fails)
        this->snapshot_firmware_();
        this->update_->check();
      }
      if (this->want_install_.exchange(false) && this->update_->state == update::UPDATE_STATE_AVAILABLE) {
        this->installing_ = true;
        this->install_failed_ = false;
        this->snapshot_firmware_();
        this->update_->perform();  // downloads, checks the MD5, then restarts into the new firmware
      }
    }
#endif
    this->restore_saved_();
    const uint32_t now = millis();
    if (now - this->period_start_ms_ < this->interval_s_ * 1000UL)
      return;
    this->period_start_ms_ += this->interval_s_ * 1000UL;
    int16_t point = GAP;  // no readings this period (sensor fault): store a gap rather than invent a value
    if (this->count_ != 0) {
      float deci = std::round(this->sum_ / this->count_ * 10.0f);
      point = static_cast<int16_t>(std::clamp(deci, -32767.0f, 32767.0f));
    }
    this->sum_ = 0;
    this->count_ = 0;
    {
      std::lock_guard<std::mutex> lock(this->buf_mutex_);
      if (this->restored_newest_ != 0) {
        // The first new point after a restore: fill the periods the device was off (or starting) with gaps.
        const int64_t clock = this->clock_now_();
        if (clock > 0) {
          const int64_t slots = std::llround(double(clock - this->restored_newest_) / this->interval_s_) - 1;
          for (int64_t i = 0; i < std::min<int64_t>(slots, this->capacity_); i++)
            this->push_locked_(GAP);
        }
        this->restored_newest_ = 0;
      }
      this->push_locked_(point);
      this->last_push_ms_ = now;
    }
    if (++this->pushes_since_save_ >= SAVE_EVERY)
      this->save_();
  }

  // A restart (update, Restart button): save first so nothing is lost. Not called on a power cut or crash.
  void on_shutdown() override { this->save_(); }

  bool canHandle(AsyncWebServerRequest *request) const override {
    char url_buf[AsyncWebServerRequest::URL_BUF_SIZE];
    auto url = request->url_to(url_buf);
    if (request->method() == HTTP_GET)
      return url == "/history.json" || url == "/" || (this->has_update_() && url == "/firmware.json") ||
             (this->raw_ != nullptr && url == "/live.json");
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
    if (url == "/live.json") {  // canHandle only takes it with a raw sensor
      AsyncResponseStream *stream = req->beginResponseStream("application/json");
      stream->print("{\"pa\":");
      this->print_value_(stream, this->raw_->has_state() ? this->raw_->state : NAN);
      stream->print("}");
      req->send(stream);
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
    const bool fw_post = url == "/firmware/check" || url == "/firmware/install";
    if (fw_post && !this->addressed_to_device_(req)) {
      req->send(403, "text/plain", "Use the device's own address");
      return;
    }
    if (fw_post && !req->get_header("X-Radon-Action").has_value()) {
      req->send(403, "text/plain", "Use the buttons on the device page");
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
    this->print_history_(stream);
    req->send(stream);  // the lock is free here: a slow client must never hold up loop()
  }

  // The body of /history.json.
  void print_history_(AsyncResponseStream *stream) {
    std::lock_guard<std::mutex> lock(this->buf_mutex_);
    const uint32_t age = this->size_ ? (millis() - this->last_push_ms_) / 1000UL : 0;
    stream->printf("{\"interval_s\":%u,\"age_s\":%u,\"now\":", (unsigned) this->interval_s_, (unsigned) age);
    this->print_value_(stream, this->sensor_->has_state() ? this->sensor_->state : NAN);
    stream->print(",\"threshold\":");
    this->print_value_(stream, this->threshold_ != nullptr && this->threshold_->has_state() ? this->threshold_->state : NAN);
    stream->print(",\"pa\":[");
    const uint16_t start = (this->head_ + this->capacity_ - this->size_) % this->capacity_;
    for (uint16_t i = 0; i < this->size_; i++) {
      const int d = this->buf_[(start + i) % this->capacity_];
      if (d == GAP) {
        stream->print(i ? ",null" : "null");
        continue;
      }
      const int a = d < 0 ? -d : d;
      stream->printf("%s%s%d.%d", i ? "," : "", d < 0 ? "-" : "", a / 10, a % 10);
    }
    stream->print("]}");
  }

  float get_setup_priority() const override { return setup_priority::WIFI - 1.0f; }

 protected:
  static constexpr int16_t GAP = INT16_MIN;  // a period with no readings (real values are clamped to +-32767)
  static constexpr uint8_t SAVE_EVERY = 6;   // points between saves to flash (30 minutes at 5-minute points)
  static constexpr uint32_t SAVE_MAGIC = 0x52484931;  // "RHI1"
  struct SavedHeader {
    uint32_t magic;
    uint32_t interval_s;
    uint16_t capacity;
    uint16_t size;
    int64_t newest;  // Unix time of the newest point
  };

  void push_locked_(int16_t point) {
    this->buf_[this->head_] = point;
    this->head_ = (this->head_ + 1) % this->capacity_;
    if (this->size_ < this->capacity_)
      this->size_++;
  }

  // Unix time from the clock, or 0 while it isn't set yet.
  int64_t clock_now_() {
#ifdef USE_TIME
    if (this->time_ != nullptr && this->time_->utcnow().is_valid())
      return static_cast<int64_t>(this->time_->timestamp_now());
#endif
    return 0;
  }

  // setup(): read the saved history into saved_; restore_saved_() places it once the clock is set.
  void load_saved_() {
#if defined(USE_ESP32) && defined(USE_TIME)
    if (this->time_ == nullptr)
      return;
    nvs_handle_t h;
    if (nvs_open("radon_hist", NVS_READONLY, &h) != ESP_OK)
      return;
    size_t len = 0;
    if (nvs_get_blob(h, "buf", nullptr, &len) == ESP_OK && len >= sizeof(SavedHeader)) {
      std::vector<uint8_t> blob(len);
      if (nvs_get_blob(h, "buf", blob.data(), &len) == ESP_OK) {
        SavedHeader hd;
        memcpy(&hd, blob.data(), sizeof(hd));
        if (hd.magic == SAVE_MAGIC && hd.interval_s == this->interval_s_ && hd.capacity == this->capacity_ &&
            hd.size <= this->capacity_ && len == sizeof(hd) + hd.size * sizeof(int16_t) && hd.newest > 0) {
          this->saved_.resize(hd.size);
          memcpy(this->saved_.data(), blob.data() + sizeof(hd), hd.size * sizeof(int16_t));
          this->saved_newest_ = hd.newest;
        }
      }
    }
    nvs_close(h);
#endif
  }

  // loop(): once the clock is set, put the saved history back if it is under 7 days old. Until then new points
  // collect as usual (the clock can take minutes after a power cut, while the router starts); they are kept after the
  // saved ones, with the time between shown as a gap. Seven days of new points make the saved history too old.
  void restore_saved_() {
    if (this->saved_.empty())
      return;
    std::lock_guard<std::mutex> lock(this->buf_mutex_);
    const int64_t clock = this->clock_now_();
    if (clock == 0 && this->size_ < this->capacity_)
      return;
    const int64_t span = int64_t(this->capacity_) * this->interval_s_;
    if (clock != 0 && this->size_ == 0) {
      const int64_t age = clock - this->saved_newest_;
      if (age >= 0 && age < span) {
        for (int16_t p : this->saved_)
          this->push_locked_(p);
        this->last_push_ms_ = millis() - static_cast<uint32_t>(age * 1000);
        this->restored_newest_ = this->saved_newest_;  // the first new point adds the gap
      }
    } else if (clock != 0) {
      // New points came first: rebuild as saved, gap, new (oldest dropped past 7 days).
      const int64_t newest_new = clock - static_cast<int64_t>((millis() - this->last_push_ms_) / 1000UL);
      const int64_t oldest_new = newest_new - int64_t(this->size_ - 1) * this->interval_s_;
      const int64_t between = oldest_new - this->saved_newest_;
      if (between > 0 && between < span) {
        std::vector<int16_t> all(this->saved_);
        const int64_t slots = std::llround(double(between) / this->interval_s_) - 1;
        all.insert(all.end(), static_cast<size_t>(std::clamp<int64_t>(slots, 0, this->capacity_)), GAP);
        const uint16_t start = (this->head_ + this->capacity_ - this->size_) % this->capacity_;
        for (uint16_t i = 0; i < this->size_; i++)
          all.push_back(this->buf_[(start + i) % this->capacity_]);
        const size_t from = all.size() > this->capacity_ ? all.size() - this->capacity_ : 0;
        this->head_ = 0;
        this->size_ = 0;
        for (size_t i = from; i < all.size(); i++)
          this->push_locked_(all[i]);
      }
    }
    this->saved_.clear();
    this->saved_.shrink_to_fit();
    this->saved_newest_ = 0;
  }

  void save_() {
    this->pushes_since_save_ = 0;
#if defined(USE_ESP32) && defined(USE_TIME)
    const int64_t clock = this->clock_now_();
    if (clock == 0 || !this->saved_.empty())
      return;  // no clock yet, or the saved history hasn't been put back: keep what is in flash
    std::vector<uint8_t> blob;
    {
      std::lock_guard<std::mutex> lock(this->buf_mutex_);
      if (this->size_ == 0)
        return;
      SavedHeader hd{SAVE_MAGIC, this->interval_s_, this->capacity_, this->size_,
                     clock - static_cast<int64_t>((millis() - this->last_push_ms_) / 1000UL)};
      if (this->restored_newest_ != 0)
        hd.newest = this->restored_newest_;  // no new point since the restore: the newest is still the saved one
      blob.resize(sizeof(hd) + this->size_ * sizeof(int16_t));
      memcpy(blob.data(), &hd, sizeof(hd));
      const uint16_t start = (this->head_ + this->capacity_ - this->size_) % this->capacity_;
      int16_t *out = reinterpret_cast<int16_t *>(blob.data() + sizeof(hd));
      for (uint16_t i = 0; i < this->size_; i++)
        out[i] = this->buf_[(start + i) % this->capacity_];
    }
    nvs_handle_t h;
    if (nvs_open("radon_hist", NVS_READWRITE, &h) != ESP_OK)
      return;
    if (nvs_set_blob(h, "buf", blob.data(), blob.size()) == ESP_OK)
      nvs_commit(h);
    nvs_close(h);
#endif
  }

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
    else if (this->install_failed_ && this->update_->state == update::UPDATE_STATE_AVAILABLE &&
             info.latest_version == this->failed_version_)
      state = "failed";  // only for the version that failed, until the next check or install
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
  // True when the request's Host header names this device: one of its IP addresses or <name>.local (or <name>),
  // with or without a port. Browsers send the name they resolved, so a rebinding domain is refused.
  static bool addressed_to_device_(AsyncWebServerRequest *req) {
    auto host_opt = req->get_header("Host");
    if (!host_opt.has_value())
      return false;
    std::string host = *host_opt;
    if (!host.empty() && host.front() == '[') {  // [IPv6]:port
      const auto end = host.find(']');
      host = end == std::string::npos ? std::string() : host.substr(1, end - 1);
    } else if (std::count(host.begin(), host.end(), ':') == 1) {
      host = host.substr(0, host.find(':'));
    }
    std::transform(host.begin(), host.end(), host.begin(), [](unsigned char c) { return std::tolower(c); });
    if (host.empty())
      return false;
    std::string name(App.get_name().c_str());
    std::transform(name.begin(), name.end(), name.begin(), [](unsigned char c) { return std::tolower(c); });
    if (host == name || host == name + ".local")
      return true;
    char buf[network::IP_ADDRESS_BUFFER_SIZE];
    for (const auto &ip : network::get_ip_addresses()) {
      if (ip.is_set() && host == ip.str_to(buf))
        return true;
    }
    return false;
  }
  update::UpdateEntity *update_{nullptr};
  std::mutex fw_mutex_;
  std::string fw_json_{"{\"state\":\"unknown\"}"};
  std::atomic<bool> want_check_{false};
  std::atomic<bool> want_install_{false};
  bool installing_{false};
  bool install_started_{false};
  bool install_failed_{false};
  std::string failed_version_;
#else
  bool has_update_() const { return false; }
#endif
  web_server_base::WebServerBase *base_;
  sensor::Sensor *sensor_{nullptr};
  sensor::Sensor *raw_{nullptr};  // optional: the unsmoothed one-second reading, served at /live.json
  number::Number *threshold_{nullptr};
  uint32_t interval_s_{300};
  uint16_t capacity_{2016};
  std::mutex buf_mutex_;  // buf_, head_, size_ and last_push_ms_: written by loop(), read by the web task
  std::vector<int16_t> buf_;
  uint16_t head_{0};
  uint16_t size_{0};
  float sum_{0};
  uint32_t count_{0};
  uint32_t period_start_ms_{0};
  uint32_t last_push_ms_{0};
  uint8_t pushes_since_save_{0};
  std::vector<int16_t> saved_;  // history read from flash, until restore_saved_() places it
  int64_t saved_newest_{0};
  int64_t restored_newest_{0};  // set from a restore until the first new point, which adds the gap
#ifdef USE_TIME
  time::RealTimeClock *time_{nullptr};
#endif
};

}  // namespace esphome::radon_history
