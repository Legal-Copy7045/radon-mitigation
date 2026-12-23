#pragma once
#include <optional>
#include <string>
#include <string_view>
enum { HTTP_GET = 1, HTTP_POST = 3 };
struct AsyncResponseStream { void printf(const char *, ...) {} void print(const char *) {} };
struct AsyncWebServerRequest {
  static constexpr int URL_BUF_SIZE = 64;
  std::string_view url_to(char *) const { return ""; }
  int method() const { return HTTP_GET; }
  void send(int, const char *, const char *) {}
  void send(AsyncResponseStream *) {}
  AsyncResponseStream *beginResponseStream(const char *) { return nullptr; }
  std::optional<std::string> get_header(const char *) const { return {}; }
};
struct AsyncWebHandler {
  virtual ~AsyncWebHandler() = default;
  virtual bool canHandle(AsyncWebServerRequest *) const = 0;
  virtual void handleRequest(AsyncWebServerRequest *) = 0;
};
namespace esphome::web_server_base {
struct WebServerBase { void init() {} void add_handler(AsyncWebHandler *) {} };
}
