// The regression's page stage: renders the device page, the Home Assistant card and the web-installer page in
// Chromium at desktop (1280x900) and phone (390x844) sizes with made-up data, and checks each view: no console
// errors, no sideways scroll, nothing wider than the page, buttons and stand-alone links at least 44x44 px on the
// phone, the twin and chart drawn, and the device page's status banner matching the reading.
//   node regression/page/run.mjs --junit <file>
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ji = process.argv.indexOf("--junit");
const junit = ji > 1 ? process.argv[ji + 1] : null;
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

// Made-up readings: 7 days around -150 Pa with a 40-minute fan stop a day ago.
const pa = Array.from({ length: 2016 }, (_, i) =>
  (i > 1700 && i < 1708) ? -1.5 : Math.round((-150 + 8 * Math.sin((2 * Math.PI * i) / 288)) * 10) / 10);
const history = { interval_s: 300, age_s: 40, now: -148.6, threshold: 75, pa };
const firmware = { current: "0.1.0", latest: "0.2.0", state: "available", summary: "Radon airflow monitor 0.2.0", release_url: "", progress: -1 };
const lib = read("web/manometer.js");
const devicePage = read("web/device-page.html").replace("/*__MANOMETER_JS__*/", lib);
const cardPage = (suction, threshold = "75", id = "radon_fan_monitor") => `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:8px;font-family:sans-serif"><div id="host"></div>
<script>${read("homeassistant/www/radon-manometer-card.js")}</script>
<script>
  const card = document.createElement("radon-manometer-card");
  card.setConfig({ ...RadonManometerCard.getStubConfig(), entity: "sensor.${id}_suction", threshold_entity: "number.${id}_vacuum_alarm_threshold" });
  const now = Date.now();
  card.hass = {
    states: {
      "sensor.${id}_suction": { state: "${suction}", last_updated: new Date().toISOString(), attributes: { unit_of_measurement: "Pa" } },
      "number.${id}_vacuum_alarm_threshold": { state: "${threshold}", attributes: {} },
    },
    callWS: async (msg) => ({ [msg.entity_ids[0]]: Array.from({ length: 288 }, (_, i) =>
      ({ s: String(-150 + 8 * Math.sin(i / 20)), lu: (now - (288 - i) * 300000) / 1000 })) }),
  };
  document.getElementById("host").appendChild(card);
</script></body></html>`;
const installer = read("web/installer/index.html").replace(/__VERSION__/g, "0.1.0");

const views = [
  { name: "device page", html: devicePage, twin: "svg", band: "ok", refuse: true },
  { name: "device page low suction", html: devicePage, twin: "svg", band: "low", history: { ...history, now: -20.4 } },
  { name: "device page fan stopped near zero", html: devicePage, twin: "svg", band: "low", history: { ...history, now: 1.2 } },
  { name: "device page connection lost", html: devicePage, twin: "svg", band: "unknown", dropAfter: 1 },
  { name: "device page failed install", html: devicePage, twin: "svg", band: "ok", firmware: { ...firmware, state: "failed" } },
  { name: "HA card", html: cardPage("-148.6"), twin: "radon-manometer-card", light: "ok" },
  { name: "HA card low suction", html: cardPage("-0.4", "75", "basement_radon_fan_monitor"), twin: "radon-manometer-card", light: "low" },
  { name: "HA card no reading", html: cardPage("unknown"), twin: "radon-manometer-card", light: "none" },
  { name: "HA card monitor offline", html: cardPage("unavailable", "unavailable"), twin: "radon-manometer-card", light: "offline" },
  { name: "HA card without a threshold", html: cardPage("-148.6", "unknown"), twin: "radon-manometer-card", light: "hidden" },
  { name: "installer", html: installer, twin: null },
];
const sizes = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };
const cases = [];
const browser = await chromium.launch();
for (const v of views) {
  for (const [size, viewport] of Object.entries(sizes)) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    // the connection-lost view drops /history.json on purpose: its failed loads are expected
    page.on("console", (m) => m.type() === "error" && !(v.dropAfter !== undefined && m.text().startsWith("Failed to load resource")) && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    let served = 0;
    await page.route("**/*", (r) => {
      const u = r.request().url();
      if (u.endsWith("/history.json") && v.dropAfter !== undefined && served++ >= v.dropAfter) return r.abort();
      if (u === "http://device.test/") return r.fulfill({ contentType: "text/html", body: v.html });
      if (u.endsWith("/history.json")) return r.fulfill({ contentType: "application/json", body: JSON.stringify(v.history || history) });
      if (u.endsWith("/live.json")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ pa: -149.7 }) });
      if (u.endsWith("/firmware.json")) return r.fulfill({ contentType: "application/json", body: JSON.stringify(v.firmware || firmware) });
      if (u.endsWith("/firmware/check")) return r.fulfill({ status: 403, contentType: "text/plain", body: "Use the device's own address" });
      if (u.includes("/esp-web-tools/")) return r.fulfill({ contentType: "text/javascript", body: "" }); // served from the site
      return r.abort();
    });
    await page.goto("http://device.test/");
    await page.waitForTimeout(700);
    if (v.dropAfter !== undefined) await page.waitForTimeout(21000);  // two missed 10-second updates
    const m = await page.evaluate(async () => {
      const all = (root) => [...root.querySelectorAll("*")].flatMap((e) => [e, ...(e.shadowRoot ? all(e.shadowRoot) : [])]);
      const els = all(document);
      const W = document.documentElement.clientWidth;
      const wide = els.filter((e) => e.getBoundingClientRect().right > W + 1).map((e) => e.tagName.toLowerCase());
      // Buttons and stand-alone links; a link inside a sentence is exempt (WCAG 2.5.8 inline exception).
      const inline = (e) => e.tagName === "A" && e.closest("p, li") !== null;
      const small = els.filter((e) => (e.tagName === "BUTTON" || e.tagName === "A") && !inline(e) && e.offsetParent !== null)
        .map((e) => ({ t: (e.textContent || "").trim().slice(0, 30), r: e.getBoundingClientRect() }))
        .filter((x) => x.r.width < 44 || x.r.height < 44).map((x) => x.t);
      return { scroll: document.documentElement.scrollWidth > W + 1, wide, small,
               svg: els.filter((e) => e.tagName.toLowerCase() === "svg").length,
               card: !!document.querySelector("radon-manometer-card"),
               goose: ((g) => !!g && getComputedStyle(g).display !== "none")(document.querySelector("#fw .goose")),
               gooseHits: ((g) => !!g && [...document.querySelectorAll("#fw h2, #fw p, #fw button")].some((e) => {
                 const range = document.createRange(); range.selectNodeContents(e);
                 return [...range.getClientRects()].some((r) => r.right > g.left && r.left < g.right && r.bottom > g.top && r.top < g.bottom); })
               )(document.querySelector("#fw .goose")?.getClientRects()[0]),
               light: els.filter((e) => e.classList.contains("light")).map((e) => (e.hidden ? "hidden" : e.dataset.light))[0],
               icon: await (async (l) => { if (!l) return 0; const i = new Image(); i.src = l.href; await i.decode().catch(() => {}); return i.naturalWidth; })(document.querySelector("link[rel=icon]")),
               band: document.getElementById("band") ? document.getElementById("band").getAttribute("data-state") : null };
    });
    const add = (check, ok, detail) => cases.push({ name: `${v.name} ${size}: ${check}`, ok, detail });
    add("no console errors", errors.length === 0, errors.join("; ").slice(0, 300));
    add("no sideways scroll", !m.scroll && m.wide.length === 0, m.wide.slice(0, 5).join(", "));
    if (size === "phone") add("tap targets 44x44", m.small.length === 0, m.small.join(", "));
    if (v.twin) add("twin and chart drawn", m.svg >= 2, `svg elements: ${m.svg}`);
    if (v.band) add("status banner matches the reading", m.band === v.band, `banner: ${m.band}, expected ${v.band}`);
    if (v.band) add("tab icon loads", m.icon === 64, `icon width: ${m.icon}`);
    if (v.band) add("goose in the firmware box, clear of its words, unless an install failed", m.goose === !v.firmware && !m.gooseHits,
                    `goose shown: ${m.goose}, over the words: ${m.gooseHits}`);
    if (v.refuse) {
      await page.click("#fw-check");
      await page.waitForTimeout(6500);  // past the page's next 5-second update
      const text = await page.textContent("#fw-text");
      add("the reason a check was refused stays on the page", /didn't work: Use the device's own address/.test(text), text);
    }
    if (v.light) add("status light matches the board's", m.light === v.light, `light: ${m.light}, expected ${v.light}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${v.name} ${size}.png` });
    await page.close();
  }
}
await browser.close();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const xml = `<?xml version="1.0"?>\n<testsuite name="page" tests="${cases.length}" failures="${cases.filter((c) => !c.ok).length}">\n` +
  cases.map((c) => `  <testcase classname="page" name="${esc(c.name)}">${c.ok ? "" : `<failure message="${esc(c.detail)}"/>`}</testcase>`).join("\n") +
  "\n</testsuite>\n";
if (junit) fs.writeFileSync(junit, xml);
for (const c of cases) console.log(`${c.ok ? "pass" : "FAIL"} ${c.name}${c.ok ? "" : ": " + c.detail}`);
process.exit(cases.some((c) => !c.ok) ? 1 : 0);
