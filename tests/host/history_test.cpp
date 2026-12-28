// Host test of radon_history's saved-history restore (tests/test_history_host.py builds and runs it).
#define USE_TIME
#define protected public
#include "../../components/radon_history/radon_history.h"
#undef protected
#include <cassert>
#include <future>
#include <cstdio>

using namespace esphome;
static constexpr int16_t G = INT16_MIN;

struct Rig {
  web_server_base::WebServerBase base;
  sensor::Sensor sens;
  time::RealTimeClock clock;
  radon_history::RadonHistory h{&base};
  Rig(std::vector<int16_t> saved, long long saved_newest) {
    g_millis = 1000;
    time::g_epoch = 0;
    h.set_sensor(&sens);
    h.set_time(&clock);
    h.set_interval_s(300);
    h.set_points(12);  // one hour of 5-minute points
    h.setup();
    h.saved_ = saved;
    h.saved_newest_ = saved_newest;
  }
  void point(float v) {  // one reading, then the end of a 5-minute period
    sens.cb(v);
    g_millis += 300000;
    h.loop();
  }
  std::vector<int16_t> series() {
    std::vector<int16_t> out;
    const uint16_t start = (h.head_ + h.capacity_ - h.size_) % h.capacity_;
    for (uint16_t i = 0; i < h.size_; i++) out.push_back(h.buf_[(start + i) % h.capacity_]);
    return out;
  }
};

int main() {
  const long long T = 1800000000;  // saved history's newest point
  {  // the clock is set before the first new point: saved, gap for the 20 minutes off, then new
    Rig r({-1500, -1510}, T);
    time::g_epoch = T + 1200;
    r.h.loop();
    assert((r.series() == std::vector<int16_t>{-1500, -1510}));
    time::g_epoch = T + 1200 + 300;
    r.point(-152.0f);
    assert((r.series() == std::vector<int16_t>{-1500, -1510, G, G, G, G, -1520}));
  }
  {  // the clock comes 15 minutes after boot (router slow after a power cut): the saved history is kept
    Rig r({-1500, -1510}, T);
    r.point(-152.0f);
    r.point(-153.0f);
    r.point(-154.0f);
    assert(!r.h.saved_.empty());
    time::g_epoch = T + 600 + 15 * 60;  // off 10 min after the last save, then 15 min of new points
    r.h.loop();
    auto s = r.series();
    assert(r.h.saved_.empty());
    assert(s.front() == -1500 && s[1] == -1510 && s.back() == -1540);
    assert(s.size() == 2 + 2 + 3);  // saved, 2 gaps (the 10 minutes off), 3 new
  }
  {  // a week (here: the whole buffer) of new points before any clock: the saved history is given up
    Rig r({-1500}, T);
    for (int i = 0; i < 12; i++) r.point(-150.0f);
    r.h.loop();
    assert(r.h.saved_.empty());
    for (auto v : r.series()) assert(v == -1500);
  }
  {  // saved history older than the buffer: dropped
    Rig r({-1500}, T);
    time::g_epoch = T + 12 * 300 + 1;
    r.h.loop();
    assert(r.h.saved_.empty() && r.h.size_ == 0);
  }
  {  // the history is sent with its lock free, so a slow client can't hold up loop()
    Rig r({-1500}, T);
    bool sent = false, was_free = false;
    g_on_send = [&] {
      sent = true;
      was_free = std::async(std::launch::async, [&] {
        const bool got = r.h.buf_mutex_.try_lock();
        if (got) r.h.buf_mutex_.unlock();
        return got;
      }).get();
    };
    AsyncWebServerRequest req;
    r.h.handleRequest(&req);
    g_on_send = nullptr;
    assert(sent && was_free);
  }
  std::puts("history host test: ok");
  return 0;
}
