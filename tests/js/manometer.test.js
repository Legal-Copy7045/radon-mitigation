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
