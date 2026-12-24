// node --test tests/js: conversions, U-tube levels and the drawings of web/manometer.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../../web/manometer.js");

test("pascals and inches of water convert both ways", () => {
  assert.equal(M.inWcToPa(1), 249.0889);
  assert.ok(Math.abs(M.paToInWc(-150) + 0.6022) < 0.0001);
  assert.ok(Math.abs(M.paToInWc(M.inWcToPa(2.5)) - 2.5) < 1e-12);
});

test("suction raises the pipe-side column and the scale reads the whole difference", () => {
  const lv = M.levels(-150);
  assert.ok(lv.valid && !lv.overRange && !lv.reversed);
  assert.ok(Math.abs(lv.shown - 0.6022) < 0.0001);
  assert.ok(Math.abs(lv.pipeRise + lv.roomDrop - lv.shown) < 1e-12);
});

test("readings beyond the scale are clamped and flagged", () => {
  const lv = M.levels(-2000); // about 8" WC
  assert.equal(lv.shown, M.SCALE_MAX_IN);
  assert.ok(lv.overRange);
});

test("a positive reading is flagged as reversed and shows zero", () => {
  const lv = M.levels(40);
  assert.ok(lv.reversed);
  assert.equal(lv.shown, 0);
});

test("no reading is not drawn as zero suction", () => {
  assert.equal(M.levels(NaN).valid, false);
  assert.match(M.manometerSvg(NaN), /no reading/);
});

test("the manometer SVG shows the reading and the alarm mark", () => {
  const svg = M.manometerSvg(-150, { threshold: 75 });
  assert.match(svg, /^<svg[^>]*>/);
  assert.match(svg, /-150\.0 Pa/);
  assert.match(svg, /alarm/);
});

test("the chart breaks the line at gaps and draws the threshold", () => {
  const now = Date.UTC(2026, 0, 1);
  const pts = [-150, -151, null, -149, -148].map((pa, i) => ({ t: now - (4 - i) * 300000, pa }));
  const svg = M.chartSvg(pts, { threshold: 75, hours: 24, now });
  assert.equal((svg.match(/<polyline/g) || []).length, 2);
  assert.match(svg, /stroke="#d32f2f"/);
});

test("device history maps to times ending at the newest point", () => {
  const now = 1_000_000_000;
  const pts = M.devicePoints({ interval_s: 300, age_s: 60, pa: [-1, -2, -3] }, now);
  assert.deepEqual(pts.map((p) => p.t), [now - 60000 - 600000, now - 60000 - 300000, now - 60000]);
});

test("the chart and the reading can be shown in other units", () => {
  const now = Date.UTC(2026, 0, 1);
  const pts = [{ t: now - 1000, pa: -170 }, { t: now, pa: -165 }];
  const labels = (svg) => (svg.match(/text-anchor="end"[^>]*>[^<]*/g) || []).map((x) => x.split(">")[1]);
  assert.deepEqual(labels(M.chartSvg(pts, { threshold: 50, now })), ["-200", "-150", "-100", "-50", "0"]);
  assert.deepEqual(labels(M.chartSvg(pts, { threshold: 50, now, unit: "inwc" })), ["-0.8", "-0.6", "-0.4", "-0.2", "0.0"]);
  assert.match(M.chartSvg(pts, { now, unit: "mbar" }), />mbar</);
  assert.match(M.manometerSvg(-169.9, { unit: "inwc" }), /-0\.68&quot; WC/);
  assert.match(M.manometerSvg(-169.9, { unit: "psi" }), /-0\.0246 psi/);
  assert.match(M.manometerSvg(-169.9, { unit: "nonsense" }), /-169\.9 Pa/);
});

test("Home Assistant readings in other units come back as pascals", () => {
  assert.ok(Math.abs(M.haToPa(-0.0246, "psi") + 169.6) < 0.1);
  assert.ok(Math.abs(M.haToPa(-0.68, "inH₂O") + 169.4) < 0.1);
  assert.equal(M.haToPa(-170, "Pa"), -170);
  assert.equal(M.haToPa(-170, undefined), -170);
});

test("a stopped fan reading just above zero is not called swapped tubes", () => {
  assert.equal(M.levels(3).reversed, false);
  assert.equal(M.levels(3).shown, 0);
  assert.doesNotMatch(M.manometerSvg(3), /tubes swapped/);
  assert.match(M.manometerSvg(40), /tubes swapped/);
});

test("zoom fits the graph to the readings and leaves out an alarm line outside them", () => {
  const now = Date.UTC(2026, 0, 1);
  const pts = [-170, -165, -168].map((pa, i) => ({ t: now - (2 - i) * 300000, pa }));
  const labels = (svg) => (svg.match(/text-anchor="end"[^>]*>[^<]*/g) || []).map((x) => x.split(">")[1]);
  const zoomed = M.chartSvg(pts, { threshold: 50, now, zoom: true });
  assert.deepEqual(labels(zoomed), ["-172.5", "-170.0", "-167.5", "-165.0", "-162.5"]);
  assert.doesNotMatch(zoomed, /stroke-dasharray="5 4"/);
  assert.match(M.chartSvg(pts, { threshold: 50, now }), /stroke-dasharray="5 4"/);
  const weak = M.chartSvg([{ t: now - 300000, pa: -60 }, { t: now, pa: -40 }], { threshold: 50, now, zoom: true });
  assert.match(weak, /stroke-dasharray="5 4"/);
});

test("the 1-hour view labels the time axis in minutes", () => {
  const now = Date.UTC(2026, 0, 1);
  const pts = [-170, -168].map((pa, i) => ({ t: now - (1 - i) * 600000, pa }));
  const ticks = (M.chartSvg(pts, { hours: 1, now }).match(/text-anchor="middle"[^>]*>[^<]*/g) || []).map((x) => x.split(">")[1]);
  assert.deepEqual(ticks, ["-60m", "-45m", "-30m", "-15m", "now"]);
  const day = (M.chartSvg(pts, { hours: 24, now }).match(/text-anchor="middle"[^>]*>[^<]*/g) || []).map((x) => x.split(">")[1]);
  assert.deepEqual(day, ["-24h", "-18h", "-12h", "-6h", "now"]);
});

test("the 5-minute Live view labels every minute", () => {
  const now = Date.UTC(2026, 0, 1);
  const pts = [-170, -168].map((pa, i) => ({ t: now - (1 - i) * 1000, pa }));
  const ticks = (M.chartSvg(pts, { hours: 5 / 60, now }).match(/text-anchor="middle"[^>]*>[^<]*/g) || []).map((x) => x.split(">")[1]);
  assert.deepEqual(ticks, ["-5m", "-4m", "-3m", "-2m", "-1m", "now"]);
});
