// Home Assistant card: a manometer twin of the radon system's suction plus its history from HA's recorder.
//   type: custom:radon-manometer-card
//   entity: sensor.radon_fan_monitor_suction                         (default)
//   threshold_entity: number.radon_fan_monitor_vacuum_alarm_threshold  (default)
//   hours: 24                                                        (default)
//   unit: pa | inwc | mmwc | mbar | psi                               (default pa: the reading and graph units)
//   zoom: false                                                       (true: fit the graph to the readings)
//   light: true                                                       (a copy of the board's status light)
//   alarm_entity, fault_entity: the binary sensors behind the light (default: entity's own Vacuum lost and
//   Pressure sensor fault, so binary_sensor.<device>_vacuum_lost for sensor.<device>_suction)
// What the board's status light shows (firmware/_core.yaml), and grey when Home Assistant can't tell.
const RADON_LIGHT = {
  ok: "Suction is fine",
  lost: "Vacuum lost: check the fan",
  fault: "Sensor fault: check its wires",
  unknown: "Waiting for the monitor",
};

class RadonManometerCard extends HTMLElement {
  setConfig(config) {
    this._config = Object.assign({
      entity: "sensor.radon_fan_monitor_suction",
      threshold_entity: "number.radon_fan_monitor_vacuum_alarm_threshold",
      hours: 24,
      unit: "pa",
      zoom: false,
      light: true,
      title: "Radon system suction",
    }, config || {});
    if (!(this._config.hours > 0)) throw new Error("hours must be a positive number");
    this._points = [];
    this._fetched = 0;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" }).innerHTML =
        '<ha-card><style>.wrap{display:grid;grid-template-columns:1fr;gap:8px;padding:0 16px 16px}' +
        '.twin{width:100%;max-width:200px;margin:0 auto}' +
        'svg{width:100%;height:auto;color:var(--primary-text-color)}' +
        // the board's colors and timing: steady green, slow red blink, fast amber blink
        '.light{display:flex;align-items:center;justify-content:center;gap:10px;font-size:15px;color:var(--primary-text-color)}' +
        '.light[hidden]{display:none}' +
        '.led{flex:none;width:16px;height:16px;border-radius:50%;background:#9ca3af;border:1px solid rgba(0,0,0,.35)}' +
        '[data-light=ok] .led{background:#22c55e;box-shadow:0 0 8px #22c55e}' +
        '[data-light=lost] .led{background:#ef4444;box-shadow:0 0 8px #ef4444;animation:led 2s step-end infinite}' +
        '[data-light=fault] .led{background:#f59e0b;box-shadow:0 0 8px #f59e0b;animation:led .5s step-end infinite}' +
        '@keyframes led{0%{opacity:1}50%{opacity:.15}}' +
        '@media (prefers-reduced-motion:reduce){.led{animation:none!important}}</style>' +
        '<h1 class="card-header"></h1><div class="wrap"><div class="light" hidden><span class="led" aria-hidden="true"></span><span class="light-text"></span></div><div class="twin"></div><div class="chart"></div></div></ha-card>';
    }
    this.shadowRoot.querySelector(".card-header").textContent = this._config.title;
  }

  // A device added since version 0.2.0 has ids starting radon_airflow_monitor: use those if the defaults don't exist.
  _useIdsThatExist(states) {
    for (const k of ["entity", "threshold_entity"]) {
      const other = this._config[k].replace(".radon_fan_monitor_", ".radon_airflow_monitor_");
      if (!states[this._config[k]] && states[other]) this._config[k] = other;
    }
  }

  set hass(hass) {
    this._hass = hass;
    this._useIdsThatExist(hass.states);
    this._drawLight(hass.states);
    const st = hass.states[this._config.entity];
    const th = hass.states[this._config.threshold_entity];
    // Home Assistant may show the sensor in another unit (psi in a US-units setup): convert back to pascals.
    this._uom = st ? st.attributes.unit_of_measurement : undefined;
    const pa = st ? RadonManometer.haToPa(parseFloat(st.state), this._uom) : NaN;
    const threshold = th ? RadonManometer.haToPa(parseFloat(th.state), th.attributes.unit_of_measurement) : undefined;
    this._threshold = isFinite(threshold) ? threshold : undefined;
    const key = st ? st.last_updated : "";
    if (key !== this._lastKey) {
      this._lastKey = key;
      this.shadowRoot.querySelector(".twin").innerHTML = RadonManometer.manometerSvg(pa, { threshold: this._threshold, unit: this._config.unit });
      if (st) this._points.push({ t: Date.parse(st.last_updated), pa: isFinite(pa) ? pa : null }); // null: a gap
      this._drawChart();
    }
    if (Date.now() - this._fetched > 5 * 60 * 1000) this._fetchHistory();
  }

  _drawLight(states) {
    const own = (name) => /^sensor\..+_suction$/.test(this._config.entity)
      ? this._config.entity.replace(/^sensor\./, "binary_sensor.").replace(/_suction$/, "_" + name) : undefined;
    const lost = states[this._config.alarm_entity || own("vacuum_lost")];
    const fault = states[this._config.fault_entity || own("pressure_sensor_fault")];
    const el = this.shadowRoot.querySelector(".light");
    el.hidden = !this._config.light || !lost || !fault; // never a green light without both sensors behind it
    if (el.hidden) return;
    const state = fault.state === "on" ? "fault" : lost.state === "on" ? "lost"
      : fault.state === "off" && lost.state === "off" ? "ok" : "unknown";
    if (el.dataset.light === state) return; // keep the blink running
    el.dataset.light = state;
    this.shadowRoot.querySelector(".light-text").textContent = RADON_LIGHT[state];
  }

  async _fetchHistory() {
    this._fetched = Date.now();
    const end = new Date();
    const start = new Date(end.getTime() - this._config.hours * 3600 * 1000);
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: [this._config.entity],
        minimal_response: true,
        no_attributes: true,
      });
      const rows = res[this._config.entity] || [];
      this._points = rows.map((r) => ({ t: (r.lu || r.lc) * 1000, pa: isFinite(parseFloat(r.s)) ? RadonManometer.haToPa(parseFloat(r.s), this._uom) : null }));
      this._drawChart();
    } catch (e) {
      this._fetched = Date.now() - 4 * 60 * 1000; // retry in a minute
    }
  }

  _drawChart() {
    this.shadowRoot.querySelector(".chart").innerHTML =
      RadonManometer.chartSvg(this._points, { threshold: this._threshold, hours: this._config.hours, unit: this._config.unit, zoom: !!this._config.zoom, gapMs: 30 * 60 * 1000, width: 440, height: 200 });
  }

  getCardSize() { return 5; }

  static getStubConfig() {
    return { entity: "sensor.radon_fan_monitor_suction", threshold_entity: "number.radon_fan_monitor_vacuum_alarm_threshold", hours: 24 };
  }
}

if (!customElements.get("radon-manometer-card")) customElements.define("radon-manometer-card", RadonManometerCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "radon-manometer-card")) {
  window.customCards.push({ type: "radon-manometer-card", name: "Radon manometer", description: "Manometer twin and history of the radon airflow monitor's suction." });
}
