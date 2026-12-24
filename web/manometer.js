// Shared drawing code for the radon manometer twin: unit conversions, U-tube levels, the manometer SVG and the
// history chart. Built into the Home Assistant card and the device page by scripts/build_web.py; tested by
// tests/js/manometer.test.js. Plain script (no modules), so it can be concatenated into both.
var RadonManometer = (function () {
  "use strict";

  var PA_PER_INWC = 249.0889; // 1 inch of water column, in pascals
  var SCALE_MAX_IN = 4.5;     // an Easy-Read style radon manometer: 0 - 4.5" WC, 0.1" per division
  // A stopped fan reads near zero, a little either side; only a reading clearly above zero means swapped tubes.
  var POSITIVE_PA = 10;

  function paToInWc(pa) { return pa / PA_PER_INWC; }
  function inWcToPa(inches) { return inches * PA_PER_INWC; }

  // Display units: pascals per unit, decimals shown, and the label (already escaped for SVG and HTML).
  var UNITS = {
    pa: { name: "Pa", per: 1, digits: 1, label: " Pa" },
    inwc: { name: "in WC", per: PA_PER_INWC, digits: 2, label: "&quot; WC" },
    mmwc: { name: "mm WC", per: 9.80665, digits: 1, label: " mm WC" },
    mbar: { name: "mbar", per: 100, digits: 2, label: " mbar" },
    psi: { name: "psi", per: 6894.757, digits: 4, label: " psi" },
  };
  function unitOf(u) { return UNITS[u] || UNITS.pa; }
  function fromPa(pa, u) { return pa / unitOf(u).per; }
  // A value in pascals as text in a unit, e.g. "-0.68&quot; WC" or "-170.0 Pa".
  function formatPa(pa, u) { var k = unitOf(u); return fmt(pa / k.per, k.digits) + k.label; }
  // Home Assistant's unit_of_measurement -> pascals per unit (it can show pressure in any of these).
  var HA_UNITS = { "Pa": 1, "hPa": 100, "kPa": 1000, "mbar": 100, "cbar": 1000, "bar": 100000, "psi": 6894.757,
    "inHg": 3386.389, "mmHg": 133.3224, "inH₂O": PA_PER_INWC, "inH2O": PA_PER_INWC, "mmH₂O": 9.80665 };
  function haToPa(value, uom) { return value * (uom && HA_UNITS[uom] ? HA_UNITS[uom] : 1); }

  // The liquid in the U-tube for a reading in Pa (negative = suction, as the sensor reports a working system).
  // On an Easy-Read (compensated) scale the pipe-side column is read directly: it rises by half the difference and
  // the room-side column drops by the other half, and the scale is printed so the pipe side shows the whole value.
  function levels(pa, max) {
    max = max || SCALE_MAX_IN;
    if (typeof pa !== "number" || !isFinite(pa)) {
      return { valid: false, inches: 0, shown: 0, pipeRise: 0, roomDrop: 0, overRange: false, reversed: false };
    }
    var suction = -paToInWc(pa);
    var reversed = pa > POSITIVE_PA;
    var shown = Math.min(Math.max(suction, 0), max);
    return {
      valid: true,
      inches: suction,
      shown: shown,
      pipeRise: shown / 2,
      roomDrop: shown / 2,
      overRange: suction > max,
      reversed: reversed,
    };
  }

  function fmt(v, digits) { return (Math.round(v * Math.pow(10, digits)) / Math.pow(10, digits)).toFixed(digits); }

  // The manometer as an SVG string. opts: {threshold: Pa (positive number, alarm when suction is weaker),
  // unit: display unit for the reading (a UNITS key; the scale stays in inches of water, like the real one),
  // color: the liquid's colour (default a dark teal), readout: false to leave the reading text off (the device
  // page shows it larger elsewhere)}. Text uses currentColor, so it follows the page's or the card's text colour.
  function manometerSvg(pa, opts) {
    opts = opts || {};
    var lv = levels(pa);
    var W = 220, H = opts.readout === false ? 450 : 490;
    var tubeL = 70, tubeR = 150, tubeW = 14, r = (tubeR - tubeL) / 2;
    // The scale is compensated: its marks are at half the real spacing, so the pipe-side column reads the whole
    // difference while each column physically moves half of it. Drawn: both columns move halfPerIn px per scale inch.
    var zeroY = 200, halfPerIn = 34;
    var top = 40, bend = 400;
    var pipeY = zeroY - lv.shown * halfPerIn;
    var roomY = zeroY + lv.shown * halfPerIn;
    var font = ' font-family="system-ui, sans-serif"';
    var u = opts.unit && UNITS[opts.unit] ? opts.unit : "pa";
    var tube = 'M' + tubeL + ' ' + top + 'V' + bend + 'a' + r + ' ' + r + ' 0 0 0 ' + (2 * r) + ' 0V' + top;
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Manometer: ' +
      (lv.valid ? formatPa(pa, u) : 'no reading') + '">');
    // glass: a soft outer edge and a pale bore
    s.push('<path d="' + tube + '" fill="none" stroke="#c9d3d1" stroke-opacity="0.6" stroke-width="' + (tubeW + 12) + '" stroke-linecap="round"/>');
    s.push('<path d="' + tube + '" fill="none" stroke="#f8faf9" stroke-width="' + (tubeW + 4) + '" stroke-linecap="round"/>');
    // liquid: from each column's level down round the bend
    var liquid = !lv.valid ? '#9ca3af' : (opts.color || '#0f5c53');
    s.push('<path class="liquid" d="M' + tubeL + ' ' + pipeY + 'V' + bend + 'a' + r + ' ' + r + ' 0 0 0 ' + (2 * r) + ' 0V' + roomY +
      '" fill="none" stroke="' + liquid + '" stroke-width="' + tubeW + '" stroke-linecap="round"/>');
    // the scale card between the tubes
    s.push('<rect x="86" y="' + (top - 16) + '" width="48" height="' + (zeroY - top + 36) + '" rx="10" fill="#ffffff" stroke="#e5e7eb"/>');
    for (var i = 0; i <= SCALE_MAX_IN * 10 + 0.001; i++) {
      var y = zeroY - (i / 10) * halfPerIn;
      if (y < top) break;
      var major = i % 10 === 0, len = major ? 10 : 5;
      var tick = major ? ' stroke="#111827" stroke-width="1.6" stroke-linecap="round"' : ' stroke="#c4c9d1" stroke-width="1"';
      s.push('<line x1="92" x2="' + (92 + len) + '" y1="' + y + '" y2="' + y + '"' + tick + '/>');
      s.push('<line x1="' + (128 - len) + '" x2="128" y1="' + y + '" y2="' + y + '"' + tick + '/>');
      if (major) s.push('<text x="110" y="' + (y + 4) + '" font-size="12" font-weight="700" fill="#111827" text-anchor="middle"' + font + '>' + (i / 10) + '</text>');
    }
    // the pipe-side level, pointed at on the scale
    if (lv.valid) s.push('<path d="M134 ' + pipeY + 'l8-6v12z" fill="' + liquid + '"/>');
    // threshold mark
    if (typeof opts.threshold === "number" && isFinite(opts.threshold) && opts.threshold > 0) {
      var ty = zeroY - Math.min(paToInWc(opts.threshold), SCALE_MAX_IN) * halfPerIn;
      s.push('<line x1="46" x2="178" y1="' + ty + '" y2="' + ty + '" stroke="#d32f2f" stroke-dasharray="4 4" stroke-width="1.5"/>');
      s.push('<rect x="0" y="' + (ty - 10) + '" width="44" height="20" rx="10" fill="#fef2f2"/>');
      s.push('<text x="22" y="' + (ty + 4) + '" font-size="11" font-weight="700" fill="#b91c1c" text-anchor="middle"' + font + '>alarm</text>');
    }
    // labels
    s.push('<g fill="currentColor" fill-opacity="0.75" font-size="12" font-weight="600" text-anchor="middle"' + font + '>' +
      '<text x="' + tubeL + '" y="14">pipe</text><text x="110" y="14">in WC</text><text x="' + tubeR + '" y="14">room</text></g>');
    if (opts.readout !== false) {
      var readout = !lv.valid ? 'no reading' : u === "inwc" ? formatPa(pa, "inwc") :
        formatPa(pa, u) + '  ·  ' + fmt(lv.inches, 2) + '&quot; WC';
      s.push('<text x="110" y="' + (H - 6) + '" font-size="15" text-anchor="middle" fill="currentColor"' + font + ' font-weight="700">' + readout + '</text>');
    } else if (!lv.valid) {
      s.push('<text x="110" y="' + (zeroY + 60) + '" font-size="12" fill="#b91c1c" text-anchor="middle"' + font + '>no reading</text>');
    }
    if (lv.overRange) s.push('<text x="110" y="' + (zeroY + 40) + '" font-size="11" fill="#b91c1c" text-anchor="middle"' + font + '>beyond scale</text>');
    if (lv.reversed) s.push('<text x="110" y="' + (zeroY + 40) + '" font-size="11" fill="#b91c1c" text-anchor="middle"' + font + '>reads positive: tubes swapped?</text>');
    s.push('</svg>');
    return s.join("");
  }

  // A round step that gives about four gridlines over range, and the decimals its labels need.
  function niceStep(range) {
    var raw = range / 4, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function stepDigits(step) {
    var d = 0;
    while (d < 6 && Math.abs(Math.round(step * Math.pow(10, d)) - step * Math.pow(10, d)) > 1e-6) d++;
    return d;
  }

  // points: [{t: ms since epoch, pa: number|null}], oldest first.
  // opts: {threshold: Pa, hours, width, height, now, unit: display unit (a UNITS key, default Pa), zoom: fit the
  //        axis to the readings instead of running from zero,
  //        color: the line's colour (default currentColor)}
  function chartSvg(points, opts) {
    opts = opts || {};
    var W = opts.width || 600, H = opts.height || 220;
    var padL = 46, padR = 10, padT = 20, padB = 24;
    var now = opts.now || Date.now();
    var span = (opts.hours || 24) * 3600 * 1000;
    var t0 = now - span;
    var vals = points.filter(function (p) { return p.pa !== null && isFinite(p.pa) && p.t >= t0; });
    var k = unitOf(opts.unit);
    var zoom = !!opts.zoom && vals.length > 0, step, lo, hi;
    var minPa = zoom ? Infinity : 0, maxPa = zoom ? -Infinity : 0;
    vals.forEach(function (p) { if (p.pa < minPa) minPa = p.pa; if (p.pa > maxPa) maxPa = p.pa; });
    if (zoom) {
      // Zoomed: the axis fits the readings shown, with a little room either side (at least 2 Pa), so small changes
      // show; zero and the alarm line are only drawn if they fall inside it.
      var pad = Math.max((maxPa - minPa) * 0.15, 2);
      minPa -= pad;
      maxPa += pad;
      step = niceStep((maxPa - minPa) / k.per);
      lo = Math.floor(minPa / k.per / step) * step;
      hi = Math.ceil(maxPa / k.per / step) * step;
    } else {
      if (opts.threshold) minPa = Math.min(minPa, -opts.threshold * 1.5);
      minPa -= 10;  // a little room below the lowest reading
      // The axis in the display unit: round steps, from a step below the lowest reading to just above zero.
      step = niceStep((maxPa - minPa) / k.per);
      lo = Math.floor(minPa / k.per / step) * step;
      hi = Math.max(Math.ceil(maxPa / k.per / step) * step, step / 4);
    }
    var digits = stepDigits(step);
    minPa = lo * k.per;
    maxPa = hi * k.per;
    function x(t) { return padL + (t - t0) / span * (W - padL - padR); }
    function y(v) { return padT + (maxPa - v) / (maxPa - minPa) * (H - padT - padB); }
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Suction history" font-family="system-ui, sans-serif">');
    // the alarm zone: suction weaker than the threshold
    var thY = opts.threshold ? Math.min(Math.max(y(-opts.threshold), padT), H - padB) : padT;  // kept inside the plot
    var thIn = !!opts.threshold && -opts.threshold >= minPa && -opts.threshold <= maxPa;
    if (opts.threshold && thY > padT) s.push('<rect x="' + padL + '" y="' + padT + '" width="' + (W - padL - padR) + '" height="' + (thY - padT) +
      '" fill="#d32f2f" fill-opacity="0.07"/>');
    for (var i = 0; lo + i * step <= hi + step * 1e-6; i++) {
      var v = lo + i * step, yv = y(v * k.per), label = (Math.abs(v) < step * 1e-6 ? 0 : v).toFixed(digits);
      s.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yv + '" y2="' + yv + '" stroke="currentColor" stroke-opacity="0.1"/>');
      s.push('<text x="' + (padL - 4) + '" y="' + (yv + 4) + '" font-size="11" text-anchor="end" fill="currentColor" fill-opacity="0.7">' + label + '</text>');
    }
    s.push('<text x="4" y="11" font-size="11" font-weight="600" fill="currentColor" fill-opacity="0.7">' + k.name.replace('"', '&quot;') + '</text>');
    var hours = opts.hours || 24, tickH = hours <= 0.1 ? 1 / 60 : hours <= 1 ? 0.25 : hours <= 24 ? 6 : 24;
    for (var h = 0; h <= hours + 1e-9; h += tickH) {
      var tx = x(t0 + h * 3600 * 1000), ago = hours - h;
      var label = ago < 1e-9 ? 'now' : hours <= 1 ? '-' + Math.round(ago * 60) + 'm' : '-' + ago + 'h';
      s.push('<text x="' + tx + '" y="' + (H - 6) + '" font-size="11" text-anchor="middle" fill="currentColor" fill-opacity="0.7">' + label + '</text>');
    }
    if (thIn) {
      s.push('<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(-opts.threshold) + '" y2="' + y(-opts.threshold) +
        '" stroke="#d32f2f" stroke-width="1.5" stroke-dasharray="5 4"/>');
    }
    // the line, broken at gaps (null values or more than 3 intervals apart)
    var seg = [], prev = null, gap = opts.gapMs || 20 * 60 * 1000;
    function flush() { if (seg.length > 1) s.push('<polyline fill="none" stroke="' + (opts.color || 'currentColor') + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="' + seg.join(" ") + '"/>'); seg = []; }
    points.forEach(function (p) {
      if (p.t < t0) return;
      if (p.pa === null || !isFinite(p.pa)) { flush(); prev = null; return; }
      if (prev !== null && p.t - prev > gap) flush();
      seg.push(fmt(x(p.t), 1) + ',' + fmt(y(p.pa), 1));
      prev = p.t;
    });
    flush();
    if (!vals.length) s.push('<text x="' + (W / 2) + '" y="' + (H / 2) + '" font-size="13" text-anchor="middle" fill="currentColor" fill-opacity="0.6">no history yet</text>');
    s.push('</svg>');
    return s.join("");
  }

  // /history.json from the device -> chart points
  function devicePoints(h, now) {
    now = now || Date.now();
    var n = h.pa.length, out = [];
    for (var i = 0; i < n; i++) out.push({ t: now - h.age_s * 1000 - (n - 1 - i) * h.interval_s * 1000, pa: h.pa[i] });
    return out;
  }

  return { PA_PER_INWC: PA_PER_INWC, SCALE_MAX_IN: SCALE_MAX_IN, POSITIVE_PA: POSITIVE_PA, paToInWc: paToInWc, inWcToPa: inWcToPa,
    UNITS: UNITS, fromPa: fromPa, formatPa: formatPa, haToPa: haToPa, niceStep: niceStep,
    levels: levels, manometerSvg: manometerSvg, chartSvg: chartSvg, devicePoints: devicePoints };
})();
if (typeof module !== "undefined" && module.exports) module.exports = RadonManometer;
