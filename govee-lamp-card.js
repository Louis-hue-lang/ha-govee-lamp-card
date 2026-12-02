/*
 * govee-lamp-card — commande du lampadaire Govee Uplighter (H60B0) comme dans l'app Govee Home.
 *
 * Zones, blancs, couleurs, anneau et débit : intégration locale ha-govee-uplighter (domaine
 * govee_uplighter), qui parle à la lampe par le réseau local, zone par zone :
 * - light.<l>                                   marche / arrêt, luminosité générale ;
 * - light.<l>_ondulante, _laterale, _inferieure  une lumière par zone (deux allumées au plus) ;
 * - number.<l>_debit                            vitesse des ondulations ;
 * - govee_uplighter.set_segments                les 8 segments de l'anneau (numérotés 1 à 8).
 * Scènes et musique : intégration cloud lasswellt/govee-homeassistant (domaine govee), facultative :
 * select.<c>_scene, select.<c>_snapshot, switch.<c>_music_mode, select.<c>_music_mode,
 * number.<c>_music_sensitivity.
 *
 * La lampe ne renvoie pas l'état de ses zones : la carte montre le dernier réglage envoyé.
 * JavaScript sans ?. ni ?? ni champs de classe, pour la WebView de l'Echo Show.
 */
const VERSION = "2.6.1";
const SEGMENTS = 8;
const ZONES = [
  { key: "ripple", suffix: "_ondulante", label: "Ondulante", icon: "M2,11C4,9 6,9 8,11C10,13 12,13 14,11C16,9 18,9 20,11L22,13V15L20,13C18,11 16,11 14,13C12,15 10,15 8,13C6,11 4,11 2,13V11M2,5C4,3 6,3 8,5C10,7 12,7 14,5C16,3 18,3 20,5L22,7V9L20,7C18,5 16,5 14,7C12,9 10,9 8,7C6,5 4,5 2,7V5M2,17C4,15 6,15 8,17C10,19 12,19 14,17C16,15 18,15 20,17L22,19V21L20,19C18,17 16,17 14,19C12,21 10,21 8,19C6,17 4,17 2,19V17Z" },
  { key: "side", suffix: "_laterale", label: "Latérale", icon: "M12,2A10,10 0 0,1 22,12A10,10 0 0,1 12,22A10,10 0 0,1 2,12A10,10 0 0,1 12,2M12,6A6,6 0 0,0 6,12A6,6 0 0,0 12,18A6,6 0 0,0 18,12A6,6 0 0,0 12,6Z" },
  { key: "lower", suffix: "_inferieure", label: "Inférieure", icon: "M8,2H16L20,14H4L8,2M11,15H13V20H18V22H6V20H11V15Z" },
];
const COLORS = [
  [255, 0, 0], [255, 128, 0], [255, 230, 0], [0, 220, 0],
  [0, 64, 255], [0, 230, 230], [150, 0, 255], [255, 255, 255],
];
const KELVIN_MIN = 2700, KELVIN_MAX = 6500;
// Ambiances en un appui (remplaçables par `presets:` dans la configuration de la carte).
// Par zone : false = éteinte, sinon { kelvin | rgb, brightness (%) } ; deux zones allumées au plus.
// Pas de teinte mélangée au plafond : un orangé pâle s'y décompose en arc-en-ciel.
const DEFAULT_PRESETS = [
  { name: "Lecture", icon: "mdi:book-open-variant", ripple: false, side: false, lower: { kelvin: 4000, brightness: 100 } },
  { name: "Chaleureux", icon: "mdi:fireplace", ripple: { kelvin: 2700, brightness: 70 }, side: false, lower: { kelvin: 2700, brightness: 50 }, flow: 5 },
  { name: "Soirée", icon: "mdi:glass-wine", ripple: { kelvin: 2700, brightness: 40 }, side: { rgb: [255, 110, 20], brightness: 40 }, lower: false, flow: 1 },
  { name: "Cinéma", icon: "mdi:movie-open", ripple: false, side: { rgb: [40, 60, 255], brightness: 15 }, lower: false },
  { name: "Océan", icon: "mdi:waves", ripple: { rgb: [0, 90, 255], brightness: 80 }, side: { rgb: [0, 200, 220], brightness: 60 }, lower: false, flow: 35 },
  { name: "Aurore", icon: "mdi:weather-night", ripple: { rgb: [0, 220, 120], brightness: 70 }, side: { rgb: [150, 0, 255], brightness: 50 }, lower: false, flow: 20 },
  { name: "Plein jour", icon: "mdi:white-balance-sunny", ripple: { kelvin: 6500, brightness: 100 }, side: false, lower: { kelvin: 6500, brightness: 100 }, flow: 10 },
];
const MUSIC_LABELS = {
  "DIY": "DIY", "Stippling": "Pointillé", "Hopping": "Sautillant", "Flowing Light": "Lumière fluide",
  "Luminous": "Lumineux", "Sprouting": "Bourgeonnant", "Rhythm": "Rythme", "Shiny": "Scintillant",
};
const ICONS = {
  power: "M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13",
  sun: "M12,8A4,4 0 0,0 8,12A4,4 0 0,0 12,16A4,4 0 0,0 16,12A4,4 0 0,0 12,8M12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6A6,6 0 0,1 18,12A6,6 0 0,1 12,18M20,8.69V4H15.31L12,0.69L8.69,4H4V8.69L0.69,12L4,15.31V20H8.69L12,23.31L15.31,20H20V15.31L23.31,12L20,8.69Z",
  sync: "M12,18A6,6 0 0,1 6,12C6,11 6.25,10.03 6.7,9.2L5.24,7.74C4.46,8.97 4,10.43 4,12A8,8 0 0,0 12,20V23L16,19L12,15M12,4V1L8,5L12,9V6A6,6 0 0,1 18,12C18,13 17.75,13.97 17.3,14.8L18.76,16.26C19.54,15.03 20,13.57 20,12A8,8 0 0,0 12,4Z",
  flow: "M12,6V9L16,5L12,1V4A8,8 0 0,0 4,12C4,13.57 4.46,15.03 5.24,16.26L6.7,14.8C6.25,13.97 6,13 6,12A6,6 0 0,1 12,6M18.76,7.74L17.3,9.2C17.74,10.04 18,11 18,12A6,6 0 0,1 12,18V15L8,19L12,23V20A8,8 0 0,0 20,12C20,10.43 19.54,8.97 18.76,7.74Z",
};

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function rgbCss(c) { return "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")"; }

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(c) {
  return "#" + c.map((v) => (v < 16 ? "0" : "") + v.toString(16)).join("");
}

function sameRgb(a, b) { return !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }

// Teinte d'affichage d'un blanc (même approximation que l'app Govee)
function kelvinRgb(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255;
  }
  return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))));
}

// Govee met des espaces insécables dans certains noms de scène
function clean(s) { return String(s).replace(/ /g, " "); }

// Part i d'un anneau découpé en 8, en partant du haut, dans le sens horaire
function arcPath(i, rOut, rIn) {
  const step = (2 * Math.PI) / SEGMENTS, gap = 0.025;
  const a0 = -Math.PI / 2 + i * step + gap, a1 = a0 + step - 2 * gap;
  const p = (r, a) => (100 + r * Math.cos(a)).toFixed(2) + " " + (100 + r * Math.sin(a)).toFixed(2);
  return "M" + p(rOut, a0) + " A" + rOut + " " + rOut + " 0 0 1 " + p(rOut, a1) +
    " L" + p(rIn, a1) + " A" + rIn + " " + rIn + " 0 0 0 " + p(rIn, a0) + "Z";
}

function svgIcon(d) { return '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; }

function pctOf(attrs) { return attrs && attrs.brightness ? Math.max(1, Math.round(attrs.brightness / 2.55)) : 100; }

class GoveeLampCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tab = "zones";
    this._zone = "ripple";
    this._selected = [];
    for (let i = 0; i < SEGMENTS; i++) this._selected.push(true);
    this._search = "";
    this._message = "";
    this._messageTimer = null;
    this._key = null;
    this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    this.shadowRoot.addEventListener("change", (ev) => this._onChange(ev));
    this.shadowRoot.addEventListener("input", (ev) => this._onInput(ev));
  }

  setConfig(config) {
    if (!config || !config.local || config.local.indexOf("light.") !== 0) {
      throw new Error("Indiquer local: light.<lampadaire> (lumière principale de l'intégration Govee Uplighter)");
    }
    this._config = {
      local: config.local,
      lprefix: config.local.slice(6),
      // Intégration cloud, facultative : scènes et musique
      cprefix: config.entity && config.entity.indexOf("light.") === 0 ? config.entity.slice(6) : null,
      title: config.title != null ? config.title : null,
      presets: Array.isArray(config.presets) ? config.presets : DEFAULT_PRESETS,
      back: config.back || null,
    };
    this._key = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    // Redessiner seulement quand une entité du lampadaire change, pas à chaque état de la maison
    const key = this._ids().map((id) => {
      const s = hass.states[id];
      return s ? s.state + JSON.stringify(s.attributes) : "";
    }).join("|");
    if (key === this._key) return;
    this._key = key;
    this._render();
  }

  getCardSize() { return 8; }
  getGridOptions() { return { columns: "full", min_rows: 6 }; }
  static getStubConfig() { return { local: "light.lampadaire", entity: "light.salon_wave_lamp" }; }

  // --- Entités -------------------------------------------------------------

  _zoneId(key) {
    const z = ZONES.filter((x) => x.key === key)[0];
    return "light." + this._config.lprefix + z.suffix;
  }

  _flowId() { return "number." + this._config.lprefix + "_debit"; }

  _cloud(domain, suffix) { return this._config.cprefix ? domain + "." + this._config.cprefix + suffix : null; }

  // Synchro des lampes (intégration Govee Uplighter 1.3) : liste commune, une lampe meneuse ou aucune.
  // Allumé ici = cette lampe mène, les autres suivent sa marche, sa luminosité et sa teinte.
  _syncId() { return "select." + this._config.lprefix + "_synchro_des_lampes"; }

  _syncName() {
    const lamp = this._st(this._config.local);
    return lamp ? lamp.attributes.friendly_name : null;
  }

  // Retour vers une autre page : en mode kiosque la flèche des sous-vues n'apparaît pas (Echo Show, 2026-12-02)
  _backHtml() {
    return this._config.back ? '<div role="button" class="back" data-action="back" title="Retour"><ha-icon icon="mdi:arrow-left"></ha-icon></div>' : "";
  }

  _syncHtml() {
    const s = this._st(this._syncId());
    if (!s) return "";
    const on = s.state === this._syncName();
    return '<div role="button" class="sync' + (on ? " on" : "") + '" data-action="sync-toggle" title="Les autres lampes suivent celle-ci">' +
      svgIcon(ICONS.sync) + "<span>" + (on ? "Synchro : meneuse" : "Synchro") + "</span></div>";
  }

  _ids() {
    const ids = [this._config.local, this._flowId(), this._syncId()];
    ZONES.forEach((z) => ids.push(this._zoneId(z.key)));
    [["select", "_scene"], ["select", "_snapshot"], ["switch", "_music_mode"], ["select", "_music_mode"],
      ["number", "_music_sensitivity"]].forEach((p) => { const id = this._cloud(p[0], p[1]); if (id) ids.push(id); });
    return ids;
  }

  _st(id) { return id ? this._hass.states[id] : undefined; }

  _on(id) { const s = this._st(id); return !!s && s.state === "on"; }

  _segments() {
    const s = this._st(this._zoneId("side"));
    const segs = s && Array.isArray(s.attributes.segments) ? s.attributes.segments : [];
    const out = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const g = segs[i] || {};
      const rgb = g.mode === "rgb" && g.rgb ? g.rgb : kelvinRgb(g.kelvin || 4000);
      out.push({ rgb: rgb, on: g.on !== false });
    }
    return out;
  }

  // --- Commandes -----------------------------------------------------------

  _call(domain, service, data) {
    return this._hass.callService(domain, service, data).catch((err) => {
      this._toast("Commande refusée : " + ((err && err.message) || "erreur inconnue"));
    });
  }

  _toast(text) {
    this._message = text;
    if (this._messageTimer) clearTimeout(this._messageTimer);
    this._messageTimer = setTimeout(() => { this._message = ""; this._render(); }, 5000);
    this._render();
  }

  // L'intégration éteint d'elle-même la zone allumée depuis le plus longtemps s'il y en a déjà deux
  _toggleZone(key) {
    const id = this._zoneId(key);
    this._call("light", this._on(id) ? "turn_off" : "turn_on", { entity_id: id });
  }

  // Zones éteintes d'abord (place pour les autres), puis allumées : l'intégration regroupe
  // les commandes reçues en 150 ms et les envoie à la lampe en un seul message.
  _applyPreset(p) {
    const offs = ZONES.filter((z) => p[z.key] === false).map((z) => this._zoneId(z.key));
    const ons = ZONES.filter((z) => p[z.key] && typeof p[z.key] === "object");
    let chain = offs.length ? this._call("light", "turn_off", { entity_id: offs }) : Promise.resolve();
    ons.forEach((z) => {
      const s = p[z.key], data = { entity_id: this._zoneId(z.key) };
      if (s.rgb && z.key !== "lower") data.rgb_color = s.rgb;
      else if (s.kelvin) data.color_temp_kelvin = s.kelvin;
      if (s.brightness) data.brightness_pct = s.brightness;
      chain = chain.then(() => this._call("light", "turn_on", data));
    });
    if (p.flow != null) chain = chain.then(() => this._call("number", "set_value", { entity_id: this._flowId(), value: p.flow }));
    this._lastPreset = p.name;
    this._render();
  }

  _selectedSegments() {
    const out = [];
    this._selected.forEach((sel, i) => { if (sel) out.push(i + 1); });
    if (!out.length) this._toast("Sélectionne au moins un segment de l'anneau.");
    return out;
  }

  _setColor(rgb) {
    if (this._zone === "side") {
      const segments = this._selectedSegments();
      if (segments.length) this._call("govee_uplighter", "set_segments", { entity_id: this._zoneId("side"), segments: segments, rgb_color: rgb });
      return;
    }
    this._call("light", "turn_on", { entity_id: this._zoneId(this._zone), rgb_color: rgb });
  }

  _setKelvin(k) {
    if (this._zone === "side") {
      const segments = this._selectedSegments();
      if (segments.length) this._call("govee_uplighter", "set_segments", { entity_id: this._zoneId("side"), segments: segments, color_temp_kelvin: k });
      return;
    }
    this._call("light", "turn_on", { entity_id: this._zoneId(this._zone), color_temp_kelvin: k });
  }

  // --- Événements ----------------------------------------------------------

  _onClick(ev) {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, v = el.dataset.value;
    if (a === "tab") { this._tab = v; this._render(); }
    else if (a === "zone") { this._zone = v; this._tab = "zones"; this._render(); }
    else if (a === "toggle-zone") { ev.stopPropagation(); this._toggleZone(v); }
    else if (a === "power") {
      this._call("light", this._on(this._config.local) ? "turn_off" : "turn_on", { entity_id: this._config.local });
    }
    else if (a === "preset") this._applyPreset(this._config.presets[Number(v)]);
    else if (a === "back") {
      window.history.pushState(null, "", this._config.back);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }
    else if (a === "sync-toggle") {
      const s = this._st(this._syncId()), name = this._syncName();
      this._call("select", "select_option", { entity_id: this._syncId(), option: s && s.state === name ? "Désactivée" : name });
    }
    else if (a === "color") this._setColor(JSON.parse(v));
    else if (a === "segment") { const i = Number(v); this._selected[i] = !this._selected[i]; this._render(); }
    else if (a === "select-all") { this._selected = this._selected.map(() => true); this._render(); }
    else if (a === "invert") { this._selected = this._selected.map((s) => !s); this._render(); }
    else if (a === "scene" || a === "snapshot") {
      this._call("select", "select_option", { entity_id: this._cloud("select", a === "scene" ? "_scene" : "_snapshot"), option: v });
    }
    else if (a === "music-toggle") {
      const id = this._cloud("switch", "_music_mode");
      this._call("switch", this._on(id) ? "turn_off" : "turn_on", { entity_id: id });
    }
    else if (a === "music-mode") {
      this._call("select", "select_option", { entity_id: this._cloud("select", "_music_mode"), option: v });
    }
  }

  // Les curseurs n'envoient qu'au relâchement
  _onChange(ev) {
    const t = ev.target, a = t.dataset ? t.dataset.action : null, n = Number(t.value);
    if (a === "brightness") this._call("light", "turn_on", { entity_id: this._config.local, brightness_pct: n });
    else if (a === "zone-brightness") this._call("light", "turn_on", { entity_id: this._zoneId(this._zone), brightness_pct: n });
    else if (a === "kelvin") this._setKelvin(n);
    else if (a === "flow") this._call("number", "set_value", { entity_id: this._flowId(), value: n });
    else if (a === "picker") this._setColor(hexToRgb(t.value));
    else if (a === "sensitivity") this._call("number", "set_value", { entity_id: this._cloud("number", "_music_sensitivity"), value: n });
  }

  _onInput(ev) {
    const t = ev.target, a = t.dataset ? t.dataset.action : null;
    if (a === "search") {
      this._search = t.value;
      const grid = this.shadowRoot.getElementById("scenes");
      if (grid) grid.innerHTML = this._sceneButtons();
    } else if (a) {
      const out = this.shadowRoot.getElementById(a + "-value");
      if (out) out.textContent = t.value + (a === "kelvin" ? " K" : " %");
    }
  }

  // --- Rendu ---------------------------------------------------------------

  _render() {
    if (!this._hass || !this._config) return;
    const lamp = this._st(this._config.local);
    if (!lamp) {
      this.shadowRoot.innerHTML = "<style>" + STYLE + '</style><ha-card><div class="empty">Entité ' +
        esc(this._config.local) + " introuvable. L'intégration Govee Uplighter est-elle configurée ?</div></ha-card>";
      return;
    }
    const on = lamp.state === "on";
    const bri = pctOf(lamp.attributes);
    const title = this._config.title != null ? this._config.title : (lamp.attributes.friendly_name || "Lampadaire");
    // Garder la recherche active pendant un redessin
    const active = this.shadowRoot.activeElement;
    const searching = !!active && active.dataset && active.dataset.action === "search";

    let body = "";
    if (this._tab === "zones") body = this._zoneHtml();
    else if (this._tab === "scenes") body = this._scenesHtml();
    else body = this._musicHtml();
    const cloud = !!this._config.cprefix;

    this.shadowRoot.innerHTML = "<style>" + STYLE + "</style>" +
      '<ha-card class="' + (on ? "" : "off") + '">' +
      '<div class="head">' + this._backHtml() +
        '<div class="title">' + esc(title) + "</div>" + this._syncHtml() +
        '<div role="button" class="power' + (on ? " on" : "") + '" data-action="power" title="Allumer / éteindre">' + svgIcon(ICONS.power) + "</div>" +
      "</div>" +
      this._slider("brightness", 1, 100, bri, " %", svgIcon(ICONS.sun), "Luminosité générale", "bright") +
      (this._config.presets.length ? '<div class="presets">' + this._config.presets.map((p, i) =>
        '<div role="button" class="preset' + (p.name === this._lastPreset ? " current" : "") + '" data-action="preset" data-value="' + i + '">' +
        (p.icon ? '<ha-icon icon="' + esc(p.icon) + '"></ha-icon>' : "") + "<span>" + esc(p.name) + "</span></div>").join("") + "</div>" : "") +
      '<div class="zones">' + ZONES.map((z) => this._zoneTile(z)).join("") + "</div>" +
      (this._message ? '<div class="toast">' + esc(this._message) + "</div>" : "") +
      (cloud ? '<div class="tabs">' + this._tabBtn("zones", "Réglages") + this._tabBtn("scenes", "Scènes") +
        this._tabBtn("music", "Musique") + "</div>" : "") +
      '<div class="body">' + body + "</div>" +
      "</ha-card>";

    if (searching) {
      const input = this.shadowRoot.querySelector('[data-action="search"]');
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
  }

  _slider(action, min, max, value, unit, icon, label, cls) {
    return '<label class="slider ' + (cls || "") + '">' + (icon ? '<span class="ico">' + icon + "</span>" : "") +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + (action === "kelvin" ? 100 : 1) + '" value="' + value +
      '" data-action="' + action + '" aria-label="' + esc(label) + '">' +
      '<output id="' + action + '-value">' + value + unit + "</output></label>";
  }

  _tabBtn(key, label) {
    return '<div role="button" class="tab' + (this._tab === key ? " active" : "") + '" data-action="tab" data-value="' + key + '">' + label + "</div>";
  }

  _zoneTile(z) {
    const lit = this._on(this._zoneId(z.key));
    const current = this._tab === "zones" && this._zone === z.key;
    return '<div role="button" class="zone' + (current ? " current" : "") + (lit ? " lit" : "") + '" data-action="zone" data-value="' + z.key + '">' +
      '<div role="button" class="switch' + (lit ? " on" : "") + '" data-action="toggle-zone" data-value="' + z.key + '"><span></span></div>' +
      '<div class="zname">' + svgIcon(z.icon) + z.label + "</div></div>";
  }

  _palette(current) {
    return '<div class="label">Couleurs</div><div class="palette">' +
      COLORS.map((c) => '<div role="button" class="swatch' + (sameRgb(c, current) ? " current" : "") +
        '" style="background:' + rgbCss(c) + '" data-action="color" data-value="' + JSON.stringify(c) + '"></div>').join("") +
      '<label class="swatch picker" title="Autre couleur"><input type="color" value="' + rgbToHex(current || [255, 160, 60]) + '" data-action="picker"></label></div>';
  }

  _zoneHtml() {
    const st = this._st(this._zoneId(this._zone));
    if (!st) return '<div class="hint">Entité ' + esc(this._zoneId(this._zone)) + " introuvable.</div>";
    const a = st.attributes;
    const zoneBri = this._slider("zone-brightness", 1, 100, pctOf(a), " %", "", "Luminosité de la zone");
    const kelvin = a.color_temp_kelvin || 4000;
    const white = '<div class="label">Blanc</div>' + this._slider("kelvin", KELVIN_MIN, KELVIN_MAX, kelvin, " K", "", "Température de blanc", "kelvin");
    const off = st.state !== "on" ? '<div class="hint">Zone éteinte : un réglage l\'allume.</div>' : "";

    if (this._zone === "side") {
      const segs = this._segments();
      const paths = segs.map((g, i) => '<path d="' + arcPath(i, 92, 56) + '" fill="' + rgbCss(g.rgb) + '" class="seg' +
        (this._selected[i] ? " sel" : "") + (g.on ? "" : " dark") + '" data-action="segment" data-value="' + i + '"/>').join("");
      const count = this._selected.filter((s) => s).length;
      return '<div class="side">' +
        '<svg class="donut" viewBox="0 0 200 200">' + paths + '<text x="100" y="106" text-anchor="middle">' + count + " / " + SEGMENTS + "</text></svg>" +
        '<div class="side-tools">' +
          '<div class="links"><div role="button" class="link" data-action="select-all">Tout sélectionner</div>' +
          '<div role="button" class="link" data-action="invert">Inverser la sélection</div></div>' +
          this._palette(null) +
          '<div class="label">Blanc des segments choisis</div>' + this._slider("kelvin", KELVIN_MIN, KELVIN_MAX, kelvin, " K", "", "Blanc", "kelvin") +
          '<div class="label">Luminosité de l\'anneau</div>' + zoneBri + off +
        "</div></div>";
    }
    if (this._zone === "lower") {
      return '<div class="panel">' + white + '<div class="label">Luminosité</div>' + zoneBri + off + "</div>";
    }
    const flow = this._st(this._flowId());
    const flowValue = flow ? Math.round(Number(flow.state)) || 0 : 0;
    const rgb = a.color_mode === "rgb" ? a.rgb_color : null;
    return '<div class="panel">' + this._palette(rgb) + white +
      '<div class="label">Luminosité</div>' + zoneBri +
      (flow ? '<div class="label">Débit des ondulations</div>' + this._slider("flow", 0, 100, flowValue, " %", svgIcon(ICONS.flow), "Débit") : "") +
      off + "</div>";
  }

  _sceneButtons() {
    const s = this._st(this._cloud("select", "_scene"));
    if (!s) return '<div class="hint">Sélecteur de scènes absent : activez-le dans les options de l\'intégration Govee.</div>';
    const q = clean(this._search).trim().toLowerCase();
    const opts = (s.attributes.options || []).filter((o) => o !== "None" && (!q || clean(o).toLowerCase().indexOf(q) >= 0));
    if (!opts.length) return '<div class="hint">Aucune scène ne correspond.</div>';
    return opts.map((o) => '<div role="button" class="chip' + (o === s.state ? " current" : "") +
      '" data-action="scene" data-value="' + esc(o) + '">' + esc(clean(o)) + "</div>").join("");
  }

  _scenesHtml() {
    const snap = this._st(this._cloud("select", "_snapshot"));
    const snaps = snap ? (snap.attributes.options || []).filter((o) => o !== "None") : [];
    return '<div class="panel">' +
      (snaps.length ? '<div class="label">Mes instantanés</div><div class="chips">' +
        snaps.map((o) => '<div role="button" class="chip mine" data-action="snapshot" data-value="' + esc(o) + '">' + esc(clean(o)) + "</div>").join("") +
        "</div>" : "") +
      '<input class="search" type="search" placeholder="Rechercher une scène…" value="' + esc(this._search) + '" data-action="search">' +
      '<div class="chips scroll" id="scenes">' + this._sceneButtons() + "</div>" +
      '<div class="hint">Après une scène, l\'état des zones affiché ici n\'est plus à jour : refaites un réglage pour le recaler.</div></div>';
  }

  _musicHtml() {
    const sw = this._cloud("switch", "_music_mode");
    const sel = this._st(this._cloud("select", "_music_mode"));
    const sens = this._st(this._cloud("number", "_music_sensitivity"));
    if (!sel) return '<div class="panel"><div class="hint">Mode musique indisponible pour cette lampe.</div></div>';
    const on = this._on(sw);
    const value = sens ? Math.round(Number(sens.state)) || 50 : 50;
    return '<div class="panel">' +
      '<div class="row"><div class="label">Réagir au son (micro de la lampe)</div>' +
        '<div role="button" class="switch' + (on ? " on" : "") + '" data-action="music-toggle"><span></span></div></div>' +
      '<div class="chips">' + (sel.attributes.options || []).map((o) => '<div role="button" class="chip' +
        (on && o === sel.state ? " current" : "") + '" data-action="music-mode" data-value="' + esc(o) + '">' +
        esc(MUSIC_LABELS[o] || o) + "</div>").join("") + "</div>" +
      (sens ? '<div class="label">Sensibilité</div>' + this._slider("sensitivity", 0, 100, value, " %", "", "Sensibilité") : "") +
      "</div>";
  }
}


// --- Lampe colonne H6076 (Floor Lamp Basic) ------------------------------------------------------
// Même intégration locale (entrée de modèle H6076) : light.<c> pour toute la lampe, switch.<c>_degrade,
// govee_uplighter.set_segments pour les 7 segments (1 = en bas). Onglets calqués sur l'app Govee :
// Pleine, Sous-section, Vibrant, puis Scènes et Musique par l'intégration cloud (facultative).
const COLUMN_SEGMENTS = 7;
const COLUMN_KELVIN_MIN = 2200;
const DEFAULT_VIBRANT = [[255, 128, 0], [255, 230, 0], [0, 220, 0], [0, 230, 230], [150, 0, 255]];
// Par ambiance : kelvin ou rgb (toute la lampe), ou colors (étalées du bas vers le haut) avec gradient.
const COLUMN_PRESETS = [
  { name: "Blanc chaud", icon: "mdi:lightbulb-on", kelvin: 2200, brightness: 70 },
  { name: "Lecture", icon: "mdi:book-open-variant", kelvin: 4000, brightness: 100 },
  { name: "Coucher de soleil", icon: "mdi:weather-sunset", colors: [[255, 40, 0], [255, 120, 0], [200, 40, 120], [110, 0, 200]], gradient: true, brightness: 70 },
  { name: "Océan", icon: "mdi:waves", colors: [[0, 40, 255], [0, 140, 255], [0, 230, 230]], gradient: true, brightness: 70 },
  { name: "Aurore", icon: "mdi:weather-night", colors: [[0, 220, 120], [0, 160, 200], [150, 0, 255]], gradient: true, brightness: 60 },
  { name: "Noël", icon: "mdi:pine-tree", colors: [[255, 0, 0], [0, 200, 0], [255, 0, 0], [0, 200, 0], [255, 0, 0], [0, 200, 0], [255, 0, 0]], gradient: false, brightness: 80 },
  { name: "Cinéma", icon: "mdi:movie-open", rgb: [40, 60, 255], brightness: 10 },
];

// n couleurs réparties sur les segments (1 = en bas), interpolées entre les couleurs données
function spread(colors, n) {
  if (colors.length >= n) return colors.slice(0, n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i * (colors.length - 1)) / (n - 1);
    const a = colors[Math.floor(t)], b = colors[Math.min(colors.length - 1, Math.floor(t) + 1)], f = t - Math.floor(t);
    out.push([0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f)));
  }
  return out;
}

class GoveeColumnCard extends GoveeLampCard {
  constructor() {
    super();
    this._tab = "full";
    this._selected = [];
    for (let i = 0; i < COLUMN_SEGMENTS; i++) this._selected.push(true);
    this._vibrant = null;
  }

  setConfig(config) {
    if (!config || !config.local || config.local.indexOf("light.") !== 0) {
      throw new Error("Indiquer local: light.<lampe> (lumière de l'intégration Govee Uplighter, modèle H6076)");
    }
    this._config = {
      local: config.local,
      lprefix: config.local.slice(6),
      cprefix: config.entity && config.entity.indexOf("light.") === 0 ? config.entity.slice(6) : null,
      title: config.title != null ? config.title : null,
      presets: Array.isArray(config.presets) ? config.presets : COLUMN_PRESETS,
      back: config.back || null,
    };
    this._key = null;
    if (this._hass) this._render();
  }

  static getStubConfig() { return { local: "light.lampe_colonne", entity: "light.floor_lamp_basic" }; }

  _gradientId() { return "switch." + this._config.lprefix + "_degrade"; }

  _ids() {
    const ids = [this._config.local, this._gradientId(), this._syncId()];
    [["select", "_scene"], ["select", "_snapshot"], ["switch", "_music_mode"], ["select", "_music_mode"],
      ["number", "_music_sensitivity"]].forEach((p) => { const id = this._cloud(p[0], p[1]); if (id) ids.push(id); });
    return ids;
  }

  _segments() {
    const s = this._st(this._config.local);
    const segs = s && Array.isArray(s.attributes.segments) ? s.attributes.segments : [];
    const out = [];
    for (let i = 0; i < COLUMN_SEGMENTS; i++) {
      const g = segs[i] || {};
      out.push({ rgb: g.rgb || [255, 200, 150], on: g.on !== false, pct: g.brightness ? Math.round(g.brightness / 2.55) : 100 });
    }
    return out;
  }

  _vibrantColors() {
    if (this._vibrant) return this._vibrant;
    let v = null;
    try { v = JSON.parse(localStorage.getItem("govee-column-card:vibrant:" + this._config.local)); } catch (e) { v = null; }
    this._vibrant = Array.isArray(v) && v.length ? v : DEFAULT_VIBRANT.slice();
    return this._vibrant;
  }

  _saveVibrant(v) {
    this._vibrant = v;
    try { localStorage.setItem("govee-column-card:vibrant:" + this._config.local, JSON.stringify(v)); } catch (e) { /* navigation privée */ }
    this._render();
  }

  // Une action par couleur distincte : l'intégration regroupe tout en un seul envoi à la lampe
  _paint(colors, gradient) {
    const groups = {};
    colors.forEach((c, i) => { const k = c.join(","); (groups[k] = groups[k] || []).push(i + 1); });
    let chain = Promise.resolve();
    Object.keys(groups).forEach((k) => {
      chain = chain.then(() => this._call("govee_uplighter", "set_segments",
        { entity_id: this._config.local, segments: groups[k], rgb_color: k.split(",").map(Number) }));
    });
    if (gradient != null) {
      chain = chain.then(() => this._call("switch", gradient ? "turn_on" : "turn_off", { entity_id: this._gradientId() }));
    }
    return chain;
  }

  _applyPreset(p) {
    const data = { entity_id: this._config.local };
    if (p.brightness) data.brightness_pct = p.brightness;
    if (p.colors) {
      this._call("light", "turn_on", data).then(() => this._paint(spread(p.colors, COLUMN_SEGMENTS), p.gradient !== false));
    } else {
      if (p.rgb) data.rgb_color = p.rgb;
      else if (p.kelvin) data.color_temp_kelvin = p.kelvin;
      this._call("light", "turn_on", data);
    }
    this._lastPreset = p.name;
    this._render();
  }

  _setColor(rgb) {
    if (this._tab === "segments") {
      const segments = this._selectedSegments();
      if (segments.length) this._call("govee_uplighter", "set_segments", { entity_id: this._config.local, segments: segments, rgb_color: rgb });
    } else if (this._tab === "vibrant") {
      const v = this._vibrantColors().slice();
      if (v.length >= COLUMN_SEGMENTS) { this._toast("7 couleurs au plus (une par segment)."); return; }
      v.push(rgb);
      this._saveVibrant(v);
    } else {
      this._call("light", "turn_on", { entity_id: this._config.local, rgb_color: rgb });
    }
  }

  _onClick(ev) {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, v = el.dataset.value;
    if (a === "gradient-toggle") {
      this._call("switch", this._on(this._gradientId()) ? "turn_off" : "turn_on", { entity_id: this._gradientId() });
    } else if (a === "vibrant-remove") {
      const list = this._vibrantColors().slice();
      if (list.length <= 2) { this._toast("Gardez au moins 2 couleurs."); return; }
      list.splice(Number(v), 1);
      this._saveVibrant(list);
    } else if (a === "vibrant-apply") {
      this._call("light", "turn_on", { entity_id: this._config.local }).then(() =>
        this._paint(spread(this._vibrantColors(), COLUMN_SEGMENTS), true));
    } else {
      super._onClick(ev);
    }
  }

  _onChange(ev) {
    const t = ev.target, a = t.dataset ? t.dataset.action : null, n = Number(t.value);
    if (a === "kelvin") this._call("light", "turn_on", { entity_id: this._config.local, color_temp_kelvin: n });
    else if (a === "seg-brightness") {
      const segments = this._selectedSegments();
      if (segments.length) this._call("govee_uplighter", "set_segments", { entity_id: this._config.local, segments: segments, brightness_pct: n });
    } else super._onChange(ev);
  }

  _render() {
    if (!this._hass || !this._config) return;
    const lamp = this._st(this._config.local);
    if (!lamp) {
      this.shadowRoot.innerHTML = "<style>" + STYLE + '</style><ha-card><div class="empty">Entité ' +
        esc(this._config.local) + " introuvable. L'intégration Govee Uplighter (modèle H6076) est-elle configurée ?</div></ha-card>";
      return;
    }
    const on = lamp.state === "on";
    const title = this._config.title != null ? this._config.title : (lamp.attributes.friendly_name || "Lampe");
    const active = this.shadowRoot.activeElement;
    const searching = !!active && active.dataset && active.dataset.action === "search";
    let body;
    if (this._tab === "segments") body = this._segmentsHtml();
    else if (this._tab === "vibrant") body = this._vibrantHtml();
    else if (this._tab === "scenes") body = this._scenesHtml();
    else if (this._tab === "music") body = this._musicHtml();
    else body = this._fullHtml(lamp.attributes);
    const cloud = !!this._config.cprefix;
    this.shadowRoot.innerHTML = "<style>" + STYLE + "</style>" +
      '<ha-card class="' + (on ? "" : "off") + '">' +
      '<div class="head">' + this._backHtml() + '<div class="title">' + esc(title) + "</div>" + this._syncHtml() +
        '<div role="button" class="power' + (on ? " on" : "") + '" data-action="power" title="Allumer / éteindre">' + svgIcon(ICONS.power) + "</div></div>" +
      this._slider("brightness", 1, 100, pctOf(lamp.attributes), " %", svgIcon(ICONS.sun), "Luminosité", "bright") +
      (this._config.presets.length ? '<div class="presets">' + this._config.presets.map((p, i) =>
        '<div role="button" class="preset' + (p.name === this._lastPreset ? " current" : "") + '" data-action="preset" data-value="' + i + '">' +
        (p.icon ? '<ha-icon icon="' + esc(p.icon) + '"></ha-icon>' : "") + "<span>" + esc(p.name) + "</span></div>").join("") + "</div>" : "") +
      (this._message ? '<div class="toast">' + esc(this._message) + "</div>" : "") +
      '<div class="tabs">' + this._tabBtn("full", "Pleine") + this._tabBtn("segments", "Sous-section") + this._tabBtn("vibrant", "Vibrant") +
        (cloud ? this._tabBtn("scenes", "Scènes") + this._tabBtn("music", "Musique") : "") + "</div>" +
      '<div class="body' + (on ? "" : " dim") + '">' + body + "</div></ha-card>";
    if (searching) {
      const input = this.shadowRoot.querySelector('[data-action="search"]');
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
  }

  _fullHtml(a) {
    const rgb = a.mode === "rgb" ? a.rgb_color : null;
    const k = a.color_temp_kelvin || 4000;
    return '<div class="panel"><div class="hint">Une couleur ou un blanc pour toute la lampe.</div>' + this._palette(rgb) +
      '<div class="label">Blanc</div>' +
      '<label class="slider kelvin"><input type="range" min="' + COLUMN_KELVIN_MIN + '" max="' + KELVIN_MAX + '" step="100" value="' + k +
      '" data-action="kelvin" aria-label="Température de blanc"><output id="kelvin-value">' + k + " K</output></label></div>";
  }

  _segmentsHtml() {
    const segs = this._segments();
    const grad = this._on(this._gradientId());
    // Segment 7 en haut, comme sur la lampe
    let cells = "";
    for (let i = COLUMN_SEGMENTS - 1; i >= 0; i--) {
      const g = segs[i];
      cells += '<div role="button" class="cell' + (this._selected[i] ? " sel" : "") + (g.on ? "" : " dark") +
        '" style="background:' + rgbCss(g.rgb) + '" data-action="segment" data-value="' + i + '"><span>' + (i + 1) + "</span></div>";
    }
    const count = this._selected.filter((s) => s).length;
    const first = segs[Math.max(0, this._selected.indexOf(true))];
    return '<div class="side"><div class="column">' + cells + "</div>" +
      '<div class="side-tools">' +
        '<div class="row"><div class="label">Dégradé</div><div role="button" class="switch' + (grad ? " on" : "") + '" data-action="gradient-toggle"><span></span></div></div>' +
        '<div class="links"><div role="button" class="link" data-action="select-all">Tout sélectionner</div>' +
        '<div role="button" class="link" data-action="invert">Inverser la sélection</div></div>' +
        '<div class="hint">' + count + " segment" + (count > 1 ? "s choisis" : " choisi") + " ; 1 = en bas.</div>" +
        this._palette(null) +
        '<div class="label">Luminosité des segments choisis</div>' + this._slider("seg-brightness", 0, 100, first.pct, " %", "", "Luminosité des segments") +
      "</div></div>";
  }

  _vibrantHtml() {
    const v = this._vibrantColors();
    const bar = "linear-gradient(90deg, " + v.map(rgbCss).join(", ") + ")";
    return '<div class="panel"><div class="hint">Choisissez des couleurs : elles sont étalées en dégradé du bas vers le haut de la lampe.</div>' +
      '<div class="label">Aperçu</div><div class="vbar" style="background:' + bar + '"></div>' +
      '<div class="label">Couleurs (touchez pour retirer)</div><div class="palette">' +
      v.map((c, i) => '<div role="button" class="swatch removable" style="background:' + rgbCss(c) + '" data-action="vibrant-remove" data-value="' + i + '"><span>×</span></div>').join("") + "</div>" +
      this._palette(null).replace('<div class="label">Couleurs</div>', '<div class="label">Ajouter une couleur</div>') +
      '<div role="button" class="apply" data-action="vibrant-apply">Appliquer à la lampe</div></div>';
  }
}

const STYLE = `
  :host { display: block; }
  ha-card { padding: 16px; box-sizing: border-box; }
  ha-card.off .zones, ha-card.off .body { opacity: .45; }
  svg { width: 20px; height: 20px; fill: currentColor; flex: none; }
  [role="button"] { cursor: pointer; -webkit-tap-highlight-color: transparent; user-select: none; }
  .empty { padding: 8px; color: var(--secondary-text-color); }
  .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .title { flex: 1; font-size: 20px; font-weight: 500; }
  .back { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-right: -4px;
    background: var(--secondary-background-color, rgba(127,127,127,.15)); color: var(--primary-text-color); }
  .back ha-icon { --mdc-icon-size: 24px; }
  .sync { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 20px; font-size: 14px;
    background: var(--secondary-background-color, rgba(127,127,127,.15)); color: var(--secondary-text-color); }
  .sync.on { background: var(--primary-color, #03a9f4); color: #fff; }
  .power { width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    background: var(--secondary-background-color, rgba(127,127,127,.15)); color: var(--secondary-text-color); }
  .power svg { width: 26px; height: 26px; }
  .power.on { background: var(--primary-color, #03a9f4); color: #fff; }
  .slider { display: flex; align-items: center; gap: 10px; margin: 4px 0 10px; }
  .slider input { flex: 1; height: 36px; margin: 0; accent-color: var(--primary-color, #03a9f4); }
  .slider output { min-width: 58px; text-align: right; font-variant-numeric: tabular-nums; color: var(--secondary-text-color); }
  .slider .ico { display: flex; color: var(--secondary-text-color); }
  .bright .ico { color: #f5c518; }
  .kelvin input { -webkit-appearance: none; appearance: none; height: 14px; border-radius: 7px;
    background: linear-gradient(90deg, #ff9a2e, #ffe2b8 45%, #ffffff 60%, #cfe0ff); }
  .kelvin input::-webkit-slider-thumb { -webkit-appearance: none; width: 30px; height: 30px; border-radius: 50%;
    background: #fff; border: 3px solid var(--primary-color, #03a9f4); box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
  .preset { flex: none; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 78px; padding: 10px 8px;
    border-radius: 14px; font-size: 13px; background: var(--secondary-background-color, rgba(127,127,127,.12)); border: 2px solid transparent; }
  .preset ha-icon { --mdc-icon-size: 26px; color: var(--primary-color, #03a9f4); }
  .preset.current { border-color: var(--primary-color, #03a9f4); }
  .zones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
  .zone { border-radius: 14px; padding: 12px 8px; display: flex; flex-direction: column; align-items: center; gap: 10px;
    background: var(--secondary-background-color, rgba(127,127,127,.12)); border: 2px solid transparent; }
  .zone.current { border-color: var(--primary-color, #03a9f4); }
  .zname { display: flex; align-items: center; gap: 6px; font-size: 15px; color: var(--secondary-text-color); }
  .zone.lit .zname { color: var(--primary-text-color); }
  .zone.lit .zname svg { color: var(--primary-color, #03a9f4); }
  .switch { width: 56px; height: 32px; border-radius: 16px; background: rgba(127,127,127,.4); position: relative; flex: none; }
  .switch span { position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%; background: #fff;
    transition: left .2s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
  .switch.on { background: var(--primary-color, #03a9f4); }
  .switch.on span { left: 27px; }
  .tabs { display: flex; gap: 6px; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.3)); margin-bottom: 12px; }
  .tab { padding: 10px 14px; font-size: 15px; color: var(--secondary-text-color); border-bottom: 3px solid transparent; }
  .tab.active { color: var(--primary-color, #03a9f4); border-bottom-color: var(--primary-color, #03a9f4); }
  .label { font-size: 14px; color: var(--secondary-text-color); margin: 6px 0; }
  .palette { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; }
  .swatch { width: 44px; height: 44px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0,0,0,.2); box-sizing: border-box; }
  .swatch.current { box-shadow: 0 0 0 3px var(--card-background-color, #1c1c1c), 0 0 0 5px var(--primary-color, #03a9f4); }
  .picker { position: relative; overflow: hidden;
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
  .picker input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
  .hint { font-size: 13px; color: var(--secondary-text-color); line-height: 1.4; margin-top: 6px; }
  .side { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
  .donut { width: 200px; height: 200px; flex: none; }
  .seg { stroke: var(--card-background-color, #1c1c1c); stroke-width: 2; cursor: pointer; opacity: .45; }
  .seg.sel { opacity: 1; stroke: var(--primary-text-color, #fff); stroke-width: 3; }
  .seg.dark { fill: #333; }
  .donut text { fill: var(--secondary-text-color); font-size: 18px; }
  .side-tools { flex: 1; min-width: 220px; }
  .links { display: flex; gap: 16px; margin-bottom: 6px; }
  .link { color: var(--primary-color, #03a9f4); font-size: 14px; padding: 6px 0; }
  .search { width: 100%; box-sizing: border-box; height: 42px; border-radius: 21px; border: 1px solid var(--divider-color, rgba(127,127,127,.4));
    background: transparent; color: var(--primary-text-color); padding: 0 16px; font-size: 15px; margin: 4px 0 10px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chips.scroll { max-height: 260px; overflow-y: auto; }
  .chip { padding: 10px 14px; border-radius: 18px; font-size: 14px; background: var(--secondary-background-color, rgba(127,127,127,.15)); }
  .chip.current { background: var(--primary-color, #03a9f4); color: #fff; }
  .chip.mine { border: 1px solid var(--primary-color, #03a9f4); }
  .row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  .toast { margin: 0 0 12px; padding: 12px 14px; border-radius: 10px; font-size: 14px;
    background: var(--warning-color, #ff9800); color: #000; }
  .body.dim { opacity: .45; }
  .column { display: flex; flex-direction: column; gap: 4px; width: 84px; flex: none; padding: 6px; border-radius: 14px;
    background: var(--secondary-background-color, rgba(127,127,127,.12)); }
  .cell { height: 34px; border-radius: 8px; opacity: .45; display: flex; align-items: center; justify-content: center;
    font-size: 12px; color: rgba(0,0,0,.6); box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); }
  .cell.sel { opacity: 1; box-shadow: 0 0 0 3px var(--primary-text-color, #fff); }
  .cell.dark { background: #333 !important; color: #aaa; }
  .vbar { height: 34px; border-radius: 17px; margin-bottom: 10px; }
  .removable { position: relative; display: flex; align-items: center; justify-content: center; }
  .removable span { font-size: 20px; color: rgba(0,0,0,.55); font-weight: 700; }
  .apply { margin-top: 8px; padding: 14px; border-radius: 24px; text-align: center; font-size: 15px; font-weight: 500;
    background: var(--primary-color, #03a9f4); color: #fff; }
`;


// --- Synchro des lampes : interrupteur à 3 positions ------------------------------------------
// Gauche : les autres lampes suivent la lampe de gauche ; centre : chacune indépendante ;
// droite : elles suivent la lampe de droite. Pilote la liste « Synchro des lampes » de l'intégration.
class GoveeSyncCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._key = null;
    this.shadowRoot.addEventListener("click", (ev) => {
      const el = ev.target.closest("[data-option]");
      if (el && this._hass) {
        this._hass.callService("select", "select_option", { entity_id: this._config.entity, option: el.dataset.option });
      }
    });
  }

  setConfig(config) {
    if (!config || !config.entity || config.entity.indexOf("select.") !== 0) {
      throw new Error("Indiquer entity: select.<lampe>_synchro_des_lampes");
    }
    this._config = {
      entity: config.entity,
      title: config.title != null ? config.title : "Synchro des lampes",
      left: config.left || null, right: config.right || null,
      left_label: config.left_label || null, right_label: config.right_label || null,
      left_icon: config.left_icon || "mdi:floor-lamp", right_icon: config.right_icon || "mdi:lightbulb-fluorescent-tube-outline",
    };
    this._key = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const s = this._config ? hass.states[this._config.entity] : null;
    const key = s ? s.state + "|" + (s.attributes.options || []).join(",") : "";
    if (key === this._key) return;
    this._key = key;
    this._render();
  }

  getCardSize() { return 2; }
  getGridOptions() { return { columns: "full", rows: 2, min_rows: 2 }; }
  static getStubConfig() { return { entity: "select.lampadaire_synchro_des_lampes" }; }

  _render() {
    if (!this._hass || !this._config) return;
    const s = this._hass.states[this._config.entity];
    if (!s) {
      this.shadowRoot.innerHTML = "<ha-card><div style=\"padding:16px\">Entité " + esc(this._config.entity) + " introuvable.</div></ha-card>";
      return;
    }
    const lamps = (s.attributes.options || []).filter((o) => o !== "Désactivée");
    const left = this._config.left || lamps[0], right = this._config.right || lamps[1];
    const pos = s.state === left ? 0 : s.state === right ? 2 : 1;
    const seg = (option, label, icon, i) => '<div role="button" class="seg' + (pos === i ? " on" : "") + '" data-option="' + esc(option) + '">' +
      (icon ? '<ha-icon icon="' + esc(icon) + '"></ha-icon>' : "") + "<span>" + esc(label) + "</span></div>";
    const status = pos === 1 ? "Chaque lampe est indépendante" : "« " + (pos === 0 ? right : left) + " » suit « " + (pos === 0 ? left : right) + " »";
    this.shadowRoot.innerHTML = "<style>" + SYNC_STYLE + "</style><ha-card>" +
      '<div class="top"><ha-icon icon="mdi:sync"></ha-icon><span class="title">' + esc(this._config.title) + '</span><span class="status">' + esc(status) + "</span></div>" +
      '<div class="track pos' + pos + '"><div class="knob"></div>' +
        seg(left, this._config.left_label || "Sur " + String(left).toLowerCase(), this._config.left_icon, 0) +
        seg("Désactivée", "Non synchro", "mdi:sync-off", 1) +
        seg(right, this._config.right_label || "Sur " + String(right).toLowerCase(), this._config.right_icon, 2) +
      "</div></ha-card>";
  }
}

const SYNC_STYLE = `
  ha-card { padding: 10px 12px 12px; box-sizing: border-box; height: 100%; }
  [role="button"] { cursor: pointer; -webkit-tap-highlight-color: transparent; user-select: none; }
  .top { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 14px; }
  .top ha-icon { --mdc-icon-size: 20px; color: var(--primary-color, #03a9f4); }
  .title { font-weight: 500; }
  .status { margin-left: auto; color: var(--secondary-text-color); font-size: 12px; text-align: right; }
  .track { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); border-radius: 22px; padding: 3px;
    background: var(--secondary-background-color, rgba(127,127,127,.15)); }
  .knob { position: absolute; top: 3px; bottom: 3px; width: calc((100% - 6px) / 3); border-radius: 19px;
    background: var(--primary-color, #03a9f4); transition: left .2s ease; }
  .pos0 .knob { left: 3px; }
  .pos1 .knob { left: calc(3px + (100% - 6px) / 3); background: rgba(127,127,127,.45); }
  .pos2 .knob { left: calc(3px + 2 * (100% - 6px) / 3); }
  .seg { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 40px;
    font-size: 13px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; }
  .seg ha-icon { --mdc-icon-size: 18px; }
  .seg.on { color: #fff; font-weight: 500; }
`;


// --- Lampes du salon : une carte, trois zones (pensée pour l'écran de l'Echo Show, 960 × 600) ----------
// En haut, une colonne par lampe pour la régler seule ; en bas, la Synchro à 3 positions et les ambiances
// du salon (scripts salon_*). Les réglages fins restent dans govee-lamp-card / govee-column-card.
const SALON_ZONES = [
  ["_ondulante", "Wave", "mdi:waves"],
  ["_laterale", "Couronne", "mdi:circle-outline"],
  ["_inferieure", "Bas", "mdi:desk-lamp"],
];
const SALON_SCENES = [
  { name: "Chaleureux", icon: "mdi:fireplace", script: "script.salon_chaleureux" },
  { name: "Soirée", icon: "mdi:glass-wine", script: "script.salon_soiree" },
  { name: "Cinéma", icon: "mdi:movie-open", script: "script.salon_cinema" },
  { name: "Match", icon: "mdi:soccer", script: "script.salon_match" },
  { name: "Matin", icon: "mdi:weather-sunset-up", script: "script.salon_matin" },
  { name: "Dîner", icon: "mdi:silverware-fork-knife", script: "script.salon_diner" },
  { name: "Romantique", icon: "mdi:heart", script: "script.salon_romantique" },
  { name: "Fête", icon: "mdi:party-popper", script: "script.salon_fete" },
  { name: "Veilleuse", icon: "mdi:sleep", script: "script.salon_veilleuse" },
  { name: "Éteindre", icon: "mdi:lightbulb-group-off", script: "script.salon_eteindre" },
];

// Fond d'une pastille de teinte : couleur unie ou blanc ; réglée segment par segment (colonne), ses segments
// du bas vers le haut, fondus si le dégradé est activé, en bandes sinon (segment éteint : sombre)
function tintCss(a) {
  if (a.mode === "segments" && Array.isArray(a.segments) && a.segments.length) {
    const cols = a.segments.map((g) => (g.on === false ? "#222" : rgbCss(g.rgb || kelvinRgb(g.kelvin || 2700))));
    if (a.gradient) return "linear-gradient(to top, " + cols.join(", ") + ")";
    const n = cols.length;
    return "linear-gradient(to top, " + cols.map((c, i) => c + " " + (i * 100 / n).toFixed(1) + "% " + ((i + 1) * 100 / n).toFixed(1) + "%").join(", ") + ")";
  }
  return rgbCss(a.color_mode === "rgb" && a.rgb_color ? a.rgb_color : kelvinRgb(a.color_temp_kelvin || 2700));
}

class GoveeSalonCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._key = null;
    this._message = "";
    this._messageTimer = null;
    this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    this.shadowRoot.addEventListener("change", (ev) => this._onChange(ev));
    this.shadowRoot.addEventListener("input", (ev) => {
      const t = ev.target, out = t.dataset && this.shadowRoot.getElementById(t.dataset.out);
      if (out) out.textContent = t.value + (t.dataset.action === "kelvin" ? " K" : " %");
    });
  }

  setConfig(config) {
    const c = config || {};
    if (!c.lampadaire || !c.colonne) throw new Error("Indiquer lampadaire: light.<…> et colonne: light.<…> (intégration Govee Uplighter)");
    this._config = {
      lampadaire: c.lampadaire, colonne: c.colonne,
      lampadaire_name: c.lampadaire_name || "Lampadaire", colonne_name: c.colonne_name || "Colonne",
      lampadaire_advanced: c.lampadaire_advanced || null, colonne_advanced: c.colonne_advanced || null,
      sync: c.sync || null,
      scenes: Array.isArray(c.scenes) ? c.scenes : SALON_SCENES,
    };
    this._key = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    const key = this._ids().map((id) => {
      const s = hass.states[id];
      return s ? s.state + JSON.stringify(s.attributes) : "";
    }).join("|");
    if (key === this._key) return;
    this._key = key;
    this._render();
  }

  getCardSize() { return 10; }
  getGridOptions() { return { columns: "full", min_rows: 8 }; }
  static getStubConfig() {
    return { lampadaire: "light.lampadaire", colonne: "light.lampe_colonne", sync: "select.lampadaire_synchro_des_lampes" };
  }

  _zone(suffix) { return this._config.lampadaire + suffix; }

  _ids() {
    const c = this._config;
    return [c.lampadaire, c.colonne, c.sync].concat(SALON_ZONES.map((z) => this._zone(z[0]))).filter((x) => x);
  }

  _st(id) { return id ? this._hass.states[id] : undefined; }
  _on(id) { const s = this._st(id); return !!s && s.state === "on"; }

  _call(domain, service, data) {
    return this._hass.callService(domain, service, data).catch((err) => this._toast("Commande refusée : " + ((err && err.message) || "erreur")));
  }

  _toast(text) {
    this._message = text;
    if (this._messageTimer) clearTimeout(this._messageTimer);
    this._messageTimer = setTimeout(() => { this._message = ""; this._render(); }, 5000);
    this._render();
  }

  // Blanc du lampadaire : sur les zones allumées ; si aucune ne l'est, la Wave
  _lampadaireTargets() {
    const lit = SALON_ZONES.filter((z) => this._on(this._zone(z[0]))).map((z) => this._zone(z[0]));
    return lit.length ? lit : [this._zone("_ondulante")];
  }

  _onClick(ev) {
    const el = ev.target.closest("[data-action]");
    if (!el) return;
    const a = el.dataset.action, lamp = el.dataset.lamp, v = el.dataset.value;
    const c = this._config;
    if (a === "power") {
      const id = lamp === "colonne" ? c.colonne : c.lampadaire;
      this._call("light", this._on(id) ? "turn_off" : "turn_on", { entity_id: id });
    } else if (a === "zone") {
      const id = this._zone(v);
      this._call("light", this._on(id) ? "turn_off" : "turn_on", { entity_id: id });
    } else if (a === "sync") {
      this._call("select", "select_option", { entity_id: c.sync, option: v });
    } else if (a === "scene") {
      this._call("script", "turn_on", { entity_id: v });
      this._lastScene = v;
      this._render();
    } else if (a === "more-info") {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: v }, bubbles: true, composed: true }));
    } else if (a === "advanced") {
      window.history.pushState(null, "", v);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    }
  }

  // Curseurs : envoi au relâchement seulement
  _onChange(ev) {
    const t = ev.target, a = t.dataset ? t.dataset.action : null, lamp = t.dataset ? t.dataset.lamp : null, n = Number(t.value);
    const c = this._config;
    if (a === "brightness") {
      this._call("light", "turn_on", { entity_id: lamp === "colonne" ? c.colonne : c.lampadaire, brightness_pct: n });
    } else if (a === "kelvin") {
      if (lamp === "colonne") this._call("light", "turn_on", { entity_id: c.colonne, color_temp_kelvin: n });
      else this._call("light", "turn_on", { entity_id: this._lampadaireTargets(), color_temp_kelvin: n });
    }
  }

  _render() {
    if (!this._hass || !this._config) return;
    const c = this._config;
    if (!this._st(c.lampadaire) || !this._st(c.colonne)) {
      this.shadowRoot.innerHTML = "<style>" + SALON_STYLE + '</style><ha-card><div class="empty">Lampes introuvables : ' +
        esc(c.lampadaire) + ", " + esc(c.colonne) + ".</div></ha-card>";
      return;
    }
    this.shadowRoot.innerHTML = "<style>" + SALON_STYLE + "</style><ha-card>" +
      '<div class="top">' + this._lampHtml("lampadaire") + this._lampHtml("colonne") + "</div>" +
      (this._message ? '<div class="toast">' + esc(this._message) + "</div>" : "") +
      '<div class="bottom">' + this._syncHtml() + this._scenesHtml() + "</div></ha-card>";
  }

  _lampHtml(lamp) {
    const c = this._config, isCol = lamp === "colonne";
    const id = isCol ? c.colonne : c.lampadaire, s = this._st(id), on = s.state === "on";
    const name = isCol ? c.colonne_name : c.lampadaire_name, adv = isCol ? c.colonne_advanced : c.lampadaire_advanced;
    // Teinte affichée : celle de la colonne, ou de la Wave du lampadaire
    const ref = isCol ? s : this._st(this._zone("_ondulante"));
    const ra = ref ? ref.attributes : {};
    const segs = ra.mode === "segments";
    const kelvin = ra.color_temp_kelvin || 2700, kmin = isCol ? 2200 : 2700;
    const bri = pctOf(s.attributes);
    let zones = "";
    if (!isCol) {
      zones = '<div class="zones">' + SALON_ZONES.map((z) => {
        const lit = this._on(this._zone(z[0]));
        return '<div role="button" class="zone' + (lit ? " lit" : "") + '" data-action="zone" data-value="' + z[0] + '">' +
          '<ha-icon icon="' + z[2] + '"></ha-icon><span>' + z[1] + "</span></div>";
      }).join("") + "</div>";
    }
    return '<div class="lamp' + (on ? "" : " off") + '">' +
      '<div class="head"><span class="dot' + (segs && on ? " col" : "") + '" style="background:' + (on ? tintCss(ra) : "#444") + '"></span>' +
        '<span class="name">' + esc(name) + "</span>" +
        (adv ? '<div role="button" class="adv" data-action="advanced" data-value="' + esc(adv) + '" title="Réglages avancés"><ha-icon icon="mdi:tune-variant"></ha-icon></div>' : "") +
        '<div role="button" class="power' + (on ? " on" : "") + '" data-action="power" data-lamp="' + lamp + '">' + svgIcon(ICONS.power) + "</div></div>" +
      '<label class="slider"><span class="ico">' + svgIcon(ICONS.sun) + '</span><input type="range" min="1" max="100" value="' + bri +
        '" data-action="brightness" data-lamp="' + lamp + '" data-out="b-' + lamp + '"><output id="b-' + lamp + '">' + bri + " %</output></label>" +
      zones +
      // Couleur précise : fenêtre de Home Assistant (roue chromatique, blanc, luminosité) ; une par zone colorable du lampadaire
      '<div class="wheels">' + (isCol ? this._wheelHtml(c.colonne, "Couleur", s) :
        this._wheelHtml(this._zone("_ondulante"), "Couleur Wave") + this._wheelHtml(this._zone("_laterale"), "Couleur Couronne")) + "</div>" +
      '<label class="slider kelvin"><input type="range" min="' + kmin + '" max="6500" step="100" value="' + Math.max(kmin, kelvin) +
        '" data-action="kelvin" data-lamp="' + lamp + '" data-out="k-' + lamp + '"><output id="k-' + lamp + '">' + Math.max(kmin, kelvin) + " K</output></label>" +
      "</div>";
  }

  _wheelHtml(entity, label, state) {
    const s = state || this._st(entity), a = s ? s.attributes : {};
    const on = !!s && s.state === "on";
    return '<div role="button" class="wheel" data-action="more-info" data-value="' + esc(entity) + '">' +
      '<span class="rainbow"></span><span>' + esc(label) + "</span>" +
      (on ? '<span class="now' + (a.mode === "segments" ? " col" : "") + '" style="background:' + tintCss(a) + '"></span>' : "") + "</div>";
  }

  _syncHtml() {
    const c = this._config, s = this._st(c.sync);
    if (!s) return "";
    const pos = s.state === "Lampadaire" ? 0 : s.state === "Lampe colonne" ? 2 : 1;
    const seg = (option, label, icon, i) => '<div role="button" class="seg' + (pos === i ? " on" : "") + '" data-action="sync" data-value="' + esc(option) + '">' +
      '<ha-icon icon="' + icon + '"></ha-icon><span>' + label + "</span></div>";
    return '<div class="syncrow"><span class="label"><ha-icon icon="mdi:sync"></ha-icon>Synchro</span>' +
      '<div class="track pos' + pos + '"><div class="knob"></div>' +
        seg("Lampadaire", "Sur lampadaire", "mdi:floor-lamp", 0) + seg("Désactivée", "Non synchro", "mdi:sync-off", 1) +
        seg("Lampe colonne", "Sur colonne", "mdi:lightbulb-fluorescent-tube-outline", 2) +
      "</div></div>";
  }

  _scenesHtml() {
    return '<div class="scenes">' + this._config.scenes.map((sc) => '<div role="button" class="scene' + (sc.script === this._lastScene ? " current" : "") +
      '" data-action="scene" data-value="' + esc(sc.script) + '"><ha-icon icon="' + esc(sc.icon || "mdi:palette") + '"></ha-icon><span>' + esc(sc.name) + "</span></div>").join("") + "</div>";
  }
}

const SALON_STYLE = `
  :host { display: block; }
  ha-card { padding: 12px; box-sizing: border-box; }
  svg { width: 20px; height: 20px; fill: currentColor; flex: none; }
  [role="button"] { cursor: pointer; -webkit-tap-highlight-color: transparent; user-select: none; }
  .empty { padding: 8px; color: var(--secondary-text-color); }
  .top { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .lamp { border-radius: 16px; padding: 10px 12px; background: var(--secondary-background-color, rgba(127,127,127,.12)); }
  .lamp.off .slider, .lamp.off .zones, .lamp.off .wheels { opacity: .45; }
  .head { display: flex; align-items: center; gap: 10px; }
  .dot { width: 14px; height: 14px; border-radius: 50%; flex: none; box-shadow: 0 0 0 2px rgba(255,255,255,.15); }
  .name { flex: 1; font-size: 18px; font-weight: 500; }
  .adv { width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); }
  .adv ha-icon { --mdc-icon-size: 22px; }
  .power { width: 42px; height: 42px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    background: rgba(127,127,127,.25); color: var(--secondary-text-color); }
  .power.on { background: var(--primary-color, #03a9f4); color: #fff; }
  .slider { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
  .slider input { flex: 1; height: 36px; margin: 0; accent-color: var(--primary-color, #03a9f4); }
  .slider output { min-width: 56px; text-align: right; font-size: 13px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .slider .ico { color: #f5c518; display: flex; }
  .kelvin input { -webkit-appearance: none; appearance: none; height: 12px; border-radius: 6px;
    background: linear-gradient(90deg, #ff9a2e, #ffe2b8 45%, #ffffff 60%, #cfe0ff); }
  .kelvin input::-webkit-slider-thumb { -webkit-appearance: none; width: 26px; height: 26px; border-radius: 50%;
    background: #fff; border: 3px solid var(--primary-color, #03a9f4); box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .zones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 4px 0 6px; }
  .zone { display: flex; align-items: center; justify-content: center; gap: 6px; height: 42px; border-radius: 21px; font-size: 14px;
    background: rgba(127,127,127,.2); color: var(--secondary-text-color); }
  .zone ha-icon { --mdc-icon-size: 18px; }
  .zone.lit { background: var(--primary-color, #03a9f4); color: #fff; }
  .wheels { display: flex; gap: 8px; margin: 8px 0; }
  .wheel { flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px; height: 48px; border-radius: 24px; font-size: 15px;
    background: rgba(127,127,127,.2); }
  .rainbow { width: 26px; height: 26px; border-radius: 50%; flex: none;
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
  .now { width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 2px rgba(255,255,255,.25); }
  .now.col, .dot.col { width: 10px; height: 24px; border-radius: 5px; }
  .toast { margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; font-size: 13px; background: var(--warning-color, #ff9800); color: #000; }
  .bottom { margin-top: 12px; border-radius: 16px; padding: 10px 12px; background: var(--secondary-background-color, rgba(127,127,127,.12)); }
  .syncrow { display: flex; align-items: center; gap: 12px; }
  .syncrow .label { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 500; white-space: nowrap; }
  .syncrow .label ha-icon { --mdc-icon-size: 20px; color: var(--primary-color, #03a9f4); }
  .track { flex: 1; position: relative; display: grid; grid-template-columns: repeat(3, 1fr); border-radius: 20px; padding: 3px; background: rgba(127,127,127,.2); }
  .knob { position: absolute; top: 3px; bottom: 3px; width: calc((100% - 6px) / 3); border-radius: 17px; background: var(--primary-color, #03a9f4); transition: left .2s ease; }
  .pos0 .knob { left: 3px; }
  .pos1 .knob { left: calc(3px + (100% - 6px) / 3); background: rgba(127,127,127,.45); }
  .pos2 .knob { left: calc(3px + 2 * (100% - 6px) / 3); }
  .seg { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 42px;
    font-size: 14px; color: var(--secondary-text-color); white-space: nowrap; }
  .seg ha-icon { --mdc-icon-size: 18px; }
  .seg.on { color: #fff; font-weight: 500; }
  .scenes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 10px; }
  .scene { display: flex; align-items: center; justify-content: center; gap: 6px; height: 54px; border-radius: 14px; font-size: 15px;
    background: rgba(127,127,127,.2); }
  .scene ha-icon { --mdc-icon-size: 20px; color: var(--primary-color, #03a9f4); }
  .scene.current { box-shadow: inset 0 0 0 2px var(--primary-color, #03a9f4); }
`;

// Home Assistant remplace customElements en démarrant. Une carte enregistrée avant ce
// remplacement reste invisible ("Erreur de configuration") : fréquent sur un appareil lent.
function registerCard() {
  if (!customElements.get("home-assistant")) {
    setTimeout(registerCard, 50);
    return;
  }
  if (!customElements.get("govee-lamp-card")) {
    customElements.define("govee-lamp-card", GoveeLampCard);
    console.info("%c govee-lamp-card %c " + VERSION, "background:#7c4dff;color:#fff", "");
  }
  if (!customElements.get("govee-column-card")) customElements.define("govee-column-card", GoveeColumnCard);
  if (!customElements.get("govee-sync-card")) customElements.define("govee-sync-card", GoveeSyncCard);
  if (!customElements.get("govee-salon-card")) customElements.define("govee-salon-card", GoveeSalonCard);
}
registerCard();

window.customCards = window.customCards || [];
window.customCards.push({
  type: "govee-lamp-card",
  name: "Lampadaire Govee",
  description: "Zones, blancs, couleurs, anneau segmenté, débit, scènes et musique d'un lampadaire Govee Uplighter.",
});
window.customCards.push({
  type: "govee-column-card",
  name: "Lampe colonne Govee",
  description: "Pleine, Sous-section (7 segments, dégradé), Vibrant, scènes et musique d'une lampe Govee H6076.",
});
window.customCards.push({
  type: "govee-sync-card",
  name: "Synchro des lampes Govee",
  description: "Interrupteur à 3 positions : synchro sur une lampe, désactivée, synchro sur l'autre.",
});
window.customCards.push({
  type: "govee-salon-card",
  name: "Lampes du salon Govee",
  description: "Une colonne par lampe (lampadaire H60B0, colonne H6076), puis Synchro et ambiances du salon.",
});
