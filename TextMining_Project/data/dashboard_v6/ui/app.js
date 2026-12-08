/* Made in France, Judged by the World · Steam Multilingual Sentiment Analytics · player HUD (v4)
   Presentation layer only. Every number comes from window.DATA (written by app.py from the project files)
   or from live calls to the trained Python models through the Qt web channel.
   Colours are read from the CSS variables, so charts re-colour when the theme changes. */
"use strict";

const D = window.DATA;
const R = D.reviews;                       // [id, lang, game, positive(1/0), words, hours, helpful votes, text]
const BY_ID = new Map(R.map(r => [r[0], r]));
const LANGS = ["EN", "FR", "DE"];
const LN = { EN: "English", FR: "French", DE: "German" };
const MODELS = D.models.names;
const SHORT = { "Naive Bayes": "NB", "Logistic Regression": "LogReg", "Linear SVM": "SVM", "Random Forest": "RF" };
const GAME_SLOT = { "Clair Obscur": 0, "Dead Cells": 1, "A Plague Tale": 2, "Ghost Recon": 3, "Northgard": 4, "Wartales": 5 };
const GAME_INIT = { "Clair Obscur": "CO", "Dead Cells": "DC", "A Plague Tale": "PT", "Ghost Recon": "GR", "Northgard": "NG", "Wartales": "WT" };
const gslot = g => (D.games[g] in GAME_SLOT ? GAME_SLOT[D.games[g]] : g % 6);
const ginit = g => GAME_INIT[D.games[g]] || D.games[g].slice(0, 2).toUpperCase();
const ZONES = [["arena", "Arena", "arena"], ["lab", "Lab", "lab"], ["play", "Play", "play"]];
const TIERS = [[95, "DIAMOND", 5], [90, "PLATINUM", 4], [85, "GOLD", 3], [80, "SILVER", 2], [0, "BRONZE", 1]];

const S = {
  zone: "arena", lang: "ALL", game: -1, anim: null,
  duel: "stacked", sim: "heat", twin: 0, words: "bars", wlab: "Neg", measure: "tfidf", len: "box",
  load: "cards", cm: "Logistic Regression", mis: 0,
  pred: { lang: "EN", text: "", res: null, busy: false, hist: [], fresh: false },
  dr: { open: false, tab: "rev", q: "", lang: "ALL", label: "ALL", sel: null, tokens: null, own: null, ownText: "", clang: "EN" },
  ach: new Set(), seen: new Set(),
};

/* ---------------- helpers ---------------- */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const int = v => Math.round(Number(v)).toLocaleString("en-US");
const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]; };
const icon = (n, c) => window.icon(n, c);
const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const langs = () => S.lang === "ALL" ? LANGS : [S.lang];
const words = t => (t.trim().match(/[\p{L}\p{N}]+/gu) || []).length;
function rgba(hex, a) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function rows(lang = S.lang, game = S.game) {
  return R.filter(r => (lang === "ALL" || r[1] === lang) && (game < 0 || r[2] === game));
}
const posShare = rs => rs.length ? rs.filter(r => r[3]).length / rs.length : 0;
function steam(code, g = S.game) { return g < 0 ? mean(D.steam[code]) : D.steam[code][g]; }
function steamAll(g) { return mean(langs().map(c => D.steam[c][g])); }
function tier(p) { return TIERS.find(t => p >= t[0]); }
const langChip = c => `<span class="lc"><i class="dot b-${c.toLowerCase()}"></i>${c}</span>`;
const sentPill = (pos, full) => `<span class="${pos ? "gg" : "ko"}">${full ? (pos ? "GG · " : "KO · ") : ""}${pos ? "Positive" : "Negative"}</span>`;
const gtok = (g, sm, extra = "") => `<span class="tok${sm ? " sm" : ""} c-g${gslot(g)}" data-tip="${esc(D.games_full[g] || D.games[g])}" ${extra}>${ginit(g)}</span>`;

/* ---------------- numbers that count up or down ---------------- */
const prevNum = {};
const FMT = { int: v => int(v), pct1: v => pct(v, 1), pct0: v => pct(v, 0), f3: v => v.toFixed(3), p1: v => v.toFixed(1) + "%" };
const num = (key, v, f = "int") => `<span class="num" data-k="${key}" data-n="${v}" data-f="${f}">${FMT[f](key in prevNum ? prevNum[key] : 0)}</span>`;
function animateNums(root) {
  root.querySelectorAll("[data-k]").forEach(el => {
    const k = el.dataset.k, to = +el.dataset.n, f = FMT[el.dataset.f];
    const from = k in prevNum ? prevNum[k] : 0;
    prevNum[k] = to;
    if (reduced() || from === to) { el.textContent = f(to); return; }
    const t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / 400);
      const e = 1 - Math.pow(1 - t, 4);                 // close to cubic-bezier(.23, 1, .32, 1)
      el.textContent = f(from + (to - from) * e);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------------- building blocks ---------------- */
function seg(key, options, value, opts = {}) {
  return `<div class="seg"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>` + options.map(([v, label, ic]) =>
    `<button data-seg="${key}" data-v="${esc(v)}" class="${String(v) === String(value) ? "on" : ""}"${opts.tip ? ` data-tip="${esc(opts.tip(v))}"` : ""}>${ic ? icon(ic) : ""}${label}</button>`).join("") + "</div>";
}
function card(o) {
  return `<section class="card${o.cls ? " " + o.cls : ""}${S.anim === o.id ? " morph" : ""}" id="${o.id}" style="grid-column: span ${o.span}${o.style ? ";" + o.style : ""}">
    <div class="ch"><h3>${o.title}</h3>${o.info ? `<button class="info" data-tip="${esc(o.info)}" aria-label="About this card">${icon("info")}</button>` : ""}
      <div class="right">${o.right || ""}${o.exp === false ? "" : `<button class="icon-btn sm" data-exp="${o.id}" data-tip="Export PNG" aria-label="Export PNG">${icon("download")}</button>`}</div></div>
    ${o.sub ? `<div class="sub">${o.sub}</div>` : ""}
    <div class="cb"${o.bodyStyle ? ` style="${o.bodyStyle}"` : ""}>${o.body}</div></section>`;
}
function empty(msg, reset = true) {
  return `<div class="empty">${icon("alert")}<span>${esc(msg)}</span>${reset && (S.lang !== "ALL" || S.game >= 0) ? `<button class="btn" data-reset>${icon("reset")}Reset filters</button>` : ""}</div>`;
}
function bars(items, colorVar, opts = {}) {
  if (!items.length) return "";
  const top = Math.max(...items.map(i => Math.abs(i.v))) || 1;
  return `<div class="bars">` + items.map(i => `<div class="bar" data-word="${esc(i.t)}" data-wl="${i.lang || ""}" data-tip="${esc(i.tip || i.t + ": " + i.f)}">
      <span class="t">${esc(i.t)}</span><span class="tr"><span style="width:${(Math.abs(i.v) / top * 100).toFixed(1)}%; background:var(${i.c || colorVar})"></span></span>
      <span class="v">${esc(i.f)}</span></div>`).join("") + "</div>";
}

/* ---------------- Plotly, themed from the CSS variables ---------------- */
let pending = [], live = [];
const plot = (id, data, layout, opt = {}) => { pending.push({ id, data, layout, opt }); return `<div class="chart" id="${id}"></div>`; };
function themePatch(kind) {
  const t = css("--text"), m = css("--text-muted"), b = css("--border"), s = css("--surface");
  const p = { "font.color": t, "hoverlabel.bgcolor": s, "hoverlabel.bordercolor": b, "hoverlabel.font.color": t, "legend.font.color": t };
  if (kind === "xy") for (const ax of ["xaxis", "yaxis"]) Object.assign(p, {
    [ax + ".gridcolor"]: b, [ax + ".linecolor"]: b, [ax + ".zerolinecolor"]: b, [ax + ".tickfont.color"]: m, [ax + ".title.font.color"]: m });
  if (kind === "polar") Object.assign(p, {
    "polar.radialaxis.gridcolor": b, "polar.radialaxis.linecolor": b, "polar.radialaxis.tickfont.color": m,
    "polar.angularaxis.gridcolor": b, "polar.angularaxis.linecolor": b, "polar.angularaxis.tickfont.color": t });
  return p;
}
function setPath(obj, path, v) {
  const k = path.split("."); let o = obj;
  for (let i = 0; i < k.length - 1; i++) o = o[k[i]] = (o[k[i]] && typeof o[k[i]] === "object") ? o[k[i]] : {};
  o[k[k.length - 1]] = v;
}
function baseLayout(kind, extra) {
  const f = rem();
  const ax = { automargin: true, fixedrange: true, tickfont: { family: "JetBrains Mono", size: Math.round(f * 0.78) }, title: { font: { size: Math.round(f * 0.78) } } };
  const L = { autosize: true, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)", showlegend: false,
    font: { family: "Inter", size: Math.round(f * 0.85) }, margin: { l: 8, r: 14, t: 8, b: 8 },
    hoverlabel: { font: { family: "Inter", size: Math.round(f * 0.85) } }, transition: { duration: 0 } };
  if (kind === "xy") { L.xaxis = JSON.parse(JSON.stringify(ax)); L.yaxis = JSON.parse(JSON.stringify(ax)); L.yaxis.tickfont.family = "Inter"; L.yaxis.tickfont.size = Math.round(f * 0.82); }
  for (const [k, v] of Object.entries(extra || {})) {
    if ((k === "xaxis" || k === "yaxis" || k === "polar") && L[k]) L[k] = Object.assign(L[k], v); else L[k] = v;
  }
  for (const [k, v] of Object.entries(themePatch(kind))) setPath(L, k, v);
  return L;
}
function drawCharts() {
  live.forEach(x => { try { Plotly.purge(x.el); } catch (e) { /* already gone */ } });
  live = [];
  for (const p of pending) {
    const el = $(p.id);
    if (!el) continue;
    const kind = p.opt.kind || "xy";
    const data = typeof p.data === "function" ? p.data() : p.data;
    Plotly.newPlot(el, data, baseLayout(kind, p.layout), { displayModeBar: false, responsive: true });
    if (p.opt.onClick) el.on("plotly_click", ev => ev && ev.points && ev.points[0] && p.opt.onClick(ev.points[0]));
    if (p.opt.onTreeClick) el.on("plotly_treemapclick", ev => { p.opt.onTreeClick(ev.points[0]); return false; });
    live.push({ el, kind, restyle: p.opt.restyle });
    if (p.opt.restyle) p.opt.restyle(el);
  }
  pending = [];
}
function retheme() {
  live.forEach(x => { Plotly.relayout(x.el, themePatch(x.kind)); if (x.restyle) x.restyle(x.el); });
  if (S.zone === "lab" && S.words === "bubbles") drawBubbles();
}

/* ================= ARENA ================= */
function zoneArena() {
  const cur = rows();
  const pos = cur.filter(r => r[3]).length;
  const hero = `<section class="card hero" id="hero" style="grid-column: span 4">
      <div style="display:flex; align-items:center; gap:.4rem"><span class="lbl">XP · reviews processed</span>
        <button class="info" data-tip="${esc(`${int(R.length)} clean reviews kept out of ${int(D.raw_total)} collected from the Steam Web API. Removed: ` + D.steps.map(s => `${s.step.toLowerCase()} ${int(s.removed)}`).join(", ") + ".")}">${icon("info")}</button>
        <span class="lc" style="margin-left:auto">${pct(R.length / D.raw_total)}</span></div>
      <div class="big">${num("xp", R.length)}<small>/ ${int(D.raw_total)}</small></div>
      <div class="xp"><span style="width:${(R.length / D.raw_total * 100).toFixed(1)}%"></span></div>
      <div class="tiles">
        <div class="tile" data-tip="Positive reviews (GG) in the current filter"><span class="k"><i class="dot b-pos"></i>POSITIVE</span>${num("gg", pos)}</div>
        <div class="tile" data-tip="Negative reviews (KO) in the current filter"><span class="k"><i class="dot b-neg"></i>NEGATIVE</span>${num("ko", cur.length - pos)}</div>
        <div class="tile" data-tip="Positive share in the current filter"><span class="k">${icon("trophy")}WIN RATE</span>${num("wr", pos / Math.max(cur.length, 1), "pct1")}</div>
      </div></section>`;

  const players = `<div class="players" style="grid-column: span 8">` + LANGS.map(c => {
    const sub = rows(c);
    const ours = posShare(sub) * 100, st = steam(c);
    const lo = 40, x = v => Math.max(0, Math.min(100, (v - lo) / (100 - lo) * 100));
    const l = c.toLowerCase();
    const np = sub.filter(r => r[3]).length, nn = sub.length - np;
    return `<section class="card player tint-${l} click${S.lang === c ? " sel" : ""}" data-lang="${c}" tabindex="0" role="button"
        aria-label="Filter to ${LN[c]}" data-tip="Click to filter to ${LN[c]}">
      <div class="ph"><span class="avatar" style="border-color:var(--${l}); background:var(--${l}-t)">${c}</span>
        <span class="nmw"><span class="nm">${LN[c]}</span><span class="rv">${esc(S.game >= 0 ? D.games[S.game] : "All 6 games")}</span></span>
        <span class="ct"><span class="big">${num("pl" + c, sub.length)}</span><span class="rv">REVIEWS</span></span></div>
      <div class="psplit" data-tip="Our cleaned sample for ${LN[c]}: ${int(np)} positive and ${int(nn)} negative reviews">
        <div class="sbar"><span class="b-pos" style="width:${(np / Math.max(sub.length, 1) * 100).toFixed(1)}%"></span><span class="b-neg" style="width:${(nn / Math.max(sub.length, 1) * 100).toFixed(1)}%"></span></div>
        <div class="legend"><span><i class="dot b-pos"></i> Positive <b>${int(np)}</b></span><span><i class="dot b-neg"></i> Negative <b>${int(nn)}</b></span></div></div>
      <div class="gap" data-tip="Positive share: real Steam store ${st.toFixed(1)}% vs our collected sample ${ours.toFixed(1)}% (negatives were oversampled on purpose). Track runs from 40% to 100%.">
        <span class="rv">POSITIVE SHARE · STEAM vs OURS</span>
        <div class="track"><span class="span b-${l}" style="left:${x(Math.min(ours, st))}%; width:${Math.abs(x(st) - x(ours))}%; opacity:.35"></span>
          <span class="mk b-${l}" style="left:${x(ours)}%"></span><span class="mk" style="left:${x(st)}%; background:var(--text)"></span></div>
        <div class="legend"><span><i class="dot b-${l}"></i> Ours <b>${ours.toFixed(1)}%</b></span><span>Steam <b>${st.toFixed(1)}%</b></span>
          <span>Gap <b>${(ours - st >= 0 ? "+" : "") + (ours - st).toFixed(1)} pp</b></span></div></div>
    </section>`;
  }).join("") + "</div>";

  return { rows: "minmax(0, .9fr) minmax(0, 1.05fr) minmax(0, 1.05fr)",
           html: hero + players + duelCard() + rosterCard() + simCard() + twinCard() };
}

function duelGroups() {
  if (S.lang === "ALL") return LANGS.map(c => ({ key: c, label: c, ours: posShare(rows(c)) * 100, st: steam(c), col: "--" + c.toLowerCase() }));
  const order = D.games.map((_, i) => i).sort((a, b) => D.steam[S.lang][a] - D.steam[S.lang][b]);
  return order.map(g => ({ key: g, label: ginit(g), full: D.games[g], ours: posShare(rows(S.lang, g)) * 100, st: D.steam[S.lang][g], col: "--" + S.lang.toLowerCase() }));
}
function duelCard() {
  const G = duelGroups();
  const f = rem();
  const pick = p => { const k = p.customdata; if (k === undefined || k === null) return; if (S.lang === "ALL") setLang(k); else setGame(+k); };
  let body;
  if (S.duel === "waffle") {
    const list = S.lang === "ALL" ? G.map(g => ({ cap: `${langChip(g.key)}`, p: g.ours, tip: `${LN[g.key]} · our sample` }))
      : [{ cap: `${langChip(S.lang)} Ours`, p: posShare(rows()) * 100, tip: "Our sample" },
         { cap: `${langChip(S.lang)} Steam`, p: steam(S.lang), tip: "Real Steam store" }];
    body = `<div class="waffles" style="grid-template-columns: repeat(${list.length}, 1fr)">` + list.map(w => {
      const n = Math.round(w.p);
      return `<div class="waffle" data-tip="${esc(w.tip)}: ${w.p.toFixed(1)}% positive · 1 dot = 1%"><div class="grid">` +
        Array.from({ length: 100 }, (_, i) => `<i class="${i < n ? "b-pos" : "b-neg"}"></i>`).join("") +
        `</div><span class="cap">${w.cap}<b>${w.p.toFixed(1)}%</b></span></div>`;
    }).join("") + "</div>";
  } else if (S.duel === "dumbbell") {
    const ys = G.map(g => g.label);
    const data = () => [
      { type: "scatter", mode: "lines", x: G.flatMap(g => [g.ours, g.st, null]), y: G.flatMap(g => [g.label, g.label, null]),
        line: { width: 4 }, hoverinfo: "skip" },
      { type: "scatter", mode: "markers", name: "Ours", x: G.map(g => g.ours), y: ys, customdata: G.map(g => g.key),
        marker: { size: f * 1.05, color: G.map(g => css(g.col)), line: { width: 2 } },
        hovertemplate: "%{y} · ours %{x:.1f}% positive<extra></extra>" },
      { type: "scatter", mode: "markers", name: "Steam", x: G.map(g => g.st), y: ys, customdata: G.map(g => g.key),
        marker: { size: f * 1.05, symbol: "diamond", line: { width: 2 } },
        hovertemplate: "%{y} · Steam %{x:.1f}% positive<extra></extra>" }];
    const lo = Math.floor(Math.min(...G.map(g => Math.min(g.ours, g.st))) / 10) * 10;
    body = plot("c_duel", data, { margin: { l: 8, r: 30, t: 8, b: 8 }, xaxis: { range: [lo, 100], ticksuffix: "%" }, yaxis: { categoryorder: "array", categoryarray: ys, autorange: "reversed" } },
      { onClick: pick, restyle: el => {
          Plotly.restyle(el, { "line.color": css("--text-muted") }, [0]);
          Plotly.restyle(el, { "marker.line.color": css("--surface") }, [1]);
          Plotly.restyle(el, { "marker.color": css("--text"), "marker.line.color": css("--surface") }, [2]); } });
  } else {
    const ys = [], pv = [], keys = [];
    for (const g of G) { ys.push(`${g.label} · Ours`, `${g.label} · Steam`); pv.push(g.ours, g.st); keys.push(g.key, g.key); }
    const od = css("--on-data");
    const data = [
      { type: "bar", orientation: "h", y: ys, x: pv, customdata: keys, marker: { color: css("--pos") }, text: pv.map(v => v.toFixed(1) + "%"),
        textposition: "inside", insidetextanchor: "start", textfont: { family: "JetBrains Mono", color: od }, hovertemplate: "%{y}<br>Positive %{x:.1f}%<extra></extra>" },
      { type: "bar", orientation: "h", y: ys, x: pv.map(v => 100 - v), customdata: keys, marker: { color: css("--neg") }, text: pv.map(v => (100 - v).toFixed(1) + "%"),
        textposition: "inside", insidetextanchor: "end", textfont: { family: "JetBrains Mono", color: od }, hovertemplate: "%{y}<br>Negative %{x:.1f}%<extra></extra>" }];
    body = plot("c_duel", data, { barmode: "stack", bargap: 0.2, uniformtext: { mode: "hide", minsize: Math.round(f * 0.65) },
      xaxis: { range: [0, 100], ticksuffix: "%", dtick: 25 }, yaxis: { autorange: "reversed" }, margin: { l: 8, r: 30, t: 8, b: 8 } }, { onClick: pick });
  }
  const legend = `<span class="legend2"><span><i class="dot b-pos"></i>Positive</span><span><i class="dot b-neg"></i>Negative</span></span>`;
  return card({ id: "duel", span: 7, title: "Sentiment duel",
    info: (S.lang === "ALL" ? "Positive share per language: our collected sample vs the real Steam store. " : `${LN[S.lang]}: our sample vs the real Steam store, per game. `) +
      "Negatives were oversampled for training, so our sample is less positive than Steam. Click a bar to filter. " + D.insights.overview.join(" "),
    right: legend + seg("duel", [["stacked", "Stacked"], ["dumbbell", "Dumbbell"], ["waffle", "Waffle"]], S.duel), body });
}

function rosterCard() {
  const vals = D.games.map((_, g) => ({ g, p: S.lang === "ALL" ? mean(LANGS.map(c => D.steam[c][g])) : D.steam[S.lang][g] }))
    .sort((a, b) => b.p - a.p);
  const body = `<div class="roster">` + vals.map((v, i) => {
    const t = tier(v.p);
    return `<div class="gc${i === 0 ? " mvp" : ""}${S.game === v.g ? " sel" : ""}" data-game="${v.g}" tabindex="0" role="button"
        data-tip="${esc(D.games_full[v.g])} · ${v.p.toFixed(1)}% positive on Steam${S.lang === "ALL" ? " (mean of EN, FR, DE)" : " in " + LN[S.lang]} · click to filter">
      <div class="top">${gtok(v.g, true)}<span class="gn">${esc(D.games[v.g])}</span>
        <span class="rk">${i === 0 ? `<span class="crown">${icon("crown")}</span>` : "#" + (i + 1)}</span></div>
      <span class="tier">${t[1]}<span class="pips">${[1, 2, 3, 4, 5].map(k => `<i class="${k <= t[2] ? "f" : ""}"></i>`).join("")}</span></span>
      <div class="hpv"><span>HP</span><b>${v.p.toFixed(1)}%</b></div>
      <div class="hp"><span style="width:${v.p}%"></span></div></div>`;
  }).join("") + "</div>";
  return card({ id: "roster", span: 5, title: "Character select",
    info: "The six French-made games ranked by real Steam positive share. HP bar = positive share. Rank tiers: Diamond 95%+, Platinum 90%+, Gold 85%+, Silver 80%+, Bronze below. Crown = rank #1. Click a game to filter everything.",
    body });
}

function simCard() {
  const key = S.lang === "ALL" ? "ALL" : S.lang;
  const m = D.similarity[key];
  const n = D.games.length;
  const off = []; m.forEach((r, i) => r.forEach((v, j) => { if (j > i) off.push(v); }));
  const lo = Math.min(...off), hi = Math.max(...off);
  const t = v => (v - lo) / Math.max(hi - lo, 1e-6);
  let body;
  if (S.sim === "net") {
    body = `<svg class="net" id="net" viewBox="0 0 400 262" preserveAspectRatio="xMidYMid meet"></svg>`;
    postRender.push(() => drawNet(m, t));
  } else {
    let cells = `<div></div>` + D.games.map((_, g) => `<div class="hh">${gtok(g, true)}</div>`).join("");
    m.forEach((r, i) => {
      cells += `<div class="hh">${gtok(i, true)}</div>`;
      r.forEach((v, j) => {
        if (i === j) { cells += `<div class="hc self"><span>·</span></div>`; return; }
        const on = S.game >= 0 && (i === S.game || j === S.game);
        cells += `<div class="hc${on ? " hl" : ""}${S.game >= 0 && !on ? " fade" : ""}" data-game="${i}" style="--t:${(0.06 + 0.5 * t(v)).toFixed(3)}"
          data-tip="${esc(D.games[i])} × ${esc(D.games[j])}: cosine ${v.toFixed(3)}"><span>${v.toFixed(2)}</span></div>`;
      });
    });
    body = `<div class="heat" style="grid-template-columns: 1.45rem repeat(${n}, minmax(0, 1fr)); grid-template-rows: 1.45rem repeat(${n}, minmax(0, 1fr))">${cells}</div>`;
  }
  return card({ id: "sim", span: 5, title: "Game twins",
    info: `Cosine similarity of each game's mean TF-IDF profile (${S.lang === "ALL" ? "average of 3 languages" : LN[S.lang]}). Darker = more shared vocabulary. Click a game to filter. ${D.insights.similarity[1] || ""}`,
    right: seg("sim", [["heat", "Heatmap"], ["net", "Network"]], S.sim), body });
}
function drawNet(m, t) {
  const svg = $("net"); if (!svg) return;
  const n = D.games.length, cx = 200, cy = 130, rx = 150, ry = 86;
  const P = D.games.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  const edges = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) edges.push({ i, j, v: m[i][j], t: t(m[i][j]) });
  edges.sort((a, b) => a.t - b.t);
  const sel = S.game;
  const top = [...edges].sort((a, b) => b.v - a.v).filter(e => sel < 0 || e.i === sel || e.j === sel).slice(0, sel < 0 ? 3 : 5);
  let h = edges.map(e => {
    const on = sel >= 0 && (e.i === sel || e.j === sel);
    const op = sel >= 0 ? (on ? 0.9 : 0.08) : 0.12 + 0.7 * e.t;
    return `<line x1="${P[e.i][0]}" y1="${P[e.i][1]}" x2="${P[e.j][0]}" y2="${P[e.j][1]}" class="${on ? "on" : ""}" stroke-width="${(1 + 7 * e.t).toFixed(1)}" opacity="${op.toFixed(2)}"><title>${esc(D.games[e.i])} × ${esc(D.games[e.j])}: ${e.v.toFixed(3)}</title></line>`;
  }).join("");
  h += top.map(e => { const x = (P[e.i][0] + P[e.j][0]) / 2, y = (P[e.i][1] + P[e.j][1]) / 2;
    return `<rect class="vb" x="${x - 17}" y="${y - 9}" width="34" height="18" rx="9"/><text class="val" x="${x}" y="${y}" font-size="10.5">${e.v.toFixed(2)}</text>`; }).join("");
  h += D.games.map((g, i) => `<g class="node${sel === i ? " on" : ""}" data-game="${i}" data-tip="${esc(D.games_full[i])} · click to filter">
      <circle class="ring" cx="${P[i][0]}" cy="${P[i][1]}" r="19"/><circle cx="${P[i][0]}" cy="${P[i][1]}" r="15" style="fill:var(--g${gslot(i)})"/>
      <text x="${P[i][0]}" y="${P[i][1]}" font-size="10">${ginit(i)}</text>
      <text class="lab" x="${P[i][0]}" y="${P[i][1] + (P[i][1] > cy + 1 ? 30 : -30)}" font-size="10.5">${esc(g)}</text></g>`).join("");
  svg.innerHTML = h;
  svg.querySelectorAll(".node").forEach(el => el.onclick = () => setGame(+el.dataset.game));
}

function twinPairs() {
  return D.pairs.filter(p => S.lang === "ALL" || p.lang === S.lang)
    .filter(p => S.game < 0 || (BY_ID.get(p.a) || [])[2] === S.game || (BY_ID.get(p.b) || [])[2] === S.game)
    .filter(p => BY_ID.get(p.a) && BY_ID.get(p.b))
    .sort((a, b) => b.score - a.score).slice(0, 8);
}
function twinMark(text, shared) {
  const ws = new Set(shared.flatMap(t => t.toLowerCase().split(" ")));
  return esc(text).replace(/[\p{L}\p{N}]+/gu, w => ws.has(w.toLowerCase()) ? `<mark class="sh">${w}</mark>` : w);
}
function twinBody(list, flip) {
  if (!list.length) return empty("No twin reviews for this filter.");
  const p = list[S.twin % list.length];
  const side = id => { const r = BY_ID.get(id);
    return `<div class="tc${flip ? " flip" : ""}" data-id="${id}" tabindex="0" role="button" data-tip="Open in the inspector">
      <div class="meta">${langChip(r[1])}${sentPill(r[3])}${gtok(r[2], true)}<span class="muted mono" style="font-size:.72rem; margin-left:auto">#${r[0]}</span></div>
      <div class="tx">${twinMark(r[7], p.shared)}</div>
      <div class="tfoot"><div><span class="kick">GAME</span><b>${esc(D.games[r[2]])}</b></div><div><span class="kick">PLAYED</span><b class="mono">${r[5]} h</b></div>
        <div><span class="kick">WORDS</span><b class="mono">${int(r[4])}</b></div><div><span class="kick">HELPFUL</span><b class="mono">${int(r[6])}</b></div></div></div>`; };
  return `<div class="twin" id="twinBox">${side(p.a)}<div class="mid"><span class="kick">COSINE</span><span class="big" style="font-size:1.4rem">${p.score.toFixed(3)}</span>
      <div class="terms">${p.shared.slice(0, 3).map(t => `<span class="term">${esc(t)}</span>`).join("")}</div></div>${side(p.b)}</div>`;
}
function twinCard() {
  const list = twinPairs();
  const pager = list.length ? `<span class="pager">${list.map((_, i) => `<i class="${i === S.twin % list.length ? "on" : ""}"></i>`).join("")}</span>
    <button class="icon-btn sm" data-twin="-1" aria-label="Previous pair">${icon("left")}</button><button class="icon-btn sm" data-twin="1" aria-label="Next pair">${icon("right")}</button>` : "";
  return card({ id: "twins", span: 7, title: "Twin reviews",
    info: "Highlighted words are the terms the two reviews share. Pairs of different reviews with the highest TF-IDF cosine similarity (at least 8 words, copy-paste templates removed). Rotates every 7 s, pauses while you hover. Click a review to inspect it. " + (D.insights.similarity[0] || ""),
    right: pager, body: twinBody(list, false) });
}
let twinTimer = null;
function stepTwin(d) {
  const list = twinPairs(); if (!list.length) return;
  S.twin = (S.twin + d + list.length) % list.length;
  const c = $("twins"); if (!c) return;
  c.querySelector(".cb").innerHTML = twinBody(list, true);
  c.querySelectorAll(".pager i").forEach((el, i) => el.classList.toggle("on", i === S.twin));
  wireCommon(c);
}
function startTwinTimer() {
  clearInterval(twinTimer);
  twinTimer = setInterval(() => {
    const c = $("twins");
    if (!c || S.zone !== "arena" || S.dr.open || c.matches(":hover") || document.hidden) return;
    stepTwin(1);
  }, 7000);
}

/* ================= LAB ================= */
const MEAS = { tfidf: [() => D.tfidf, "mean TF-IDF weight", v => v.toFixed(3)],
               dist: [() => D.dist, "reviews using the word (distinctive for this class)", v => int(v)],
               freq: [() => D.freq, "word count", v => int(v)] };
function zoneLab() {
  return { rows: "minmax(0, 1.05fr) minmax(0, 1fr)", html: wordCard() + lengthCard() + loadoutCard() + scoreCard() + misplayCard() };
}
function wordData() {
  const [src, , fmt] = MEAS[S.measure];
  const n = S.lang === "ALL" ? 10 : 12;
  return langs().map(c => ({ c, list: ((src()[`${c}|${S.game}|${S.wlab}`]) || []).slice(0, n).map(([t, v]) => ({ t, v, f: fmt(v), lang: c })) }));
}
function wordCard() {
  const W = wordData();
  const has = W.some(w => w.list.length);
  let body;
  if (!has) body = empty("Not enough reviews for this filter.");
  else if (S.words === "bubbles") { body = `<svg class="bubbles" id="bub"></svg>`; postRender.push(drawBubbles); }
  else if (S.words === "treemap") {
    const ids = ["root"], labels = [""], parents = [""], values = [0], cols = [], tips = [""];
    W.forEach(w => { ids.push(w.c); labels.push(LN[w.c]); parents.push("root"); values.push(0); tips.push(LN[w.c]); });
    W.forEach(w => { const top = Math.max(...w.list.map(i => i.v)) || 1;
      w.list.forEach(i => { ids.push(w.c + "/" + i.t); labels.push(i.t); parents.push(w.c); values.push(i.v / top); tips.push(`${LN[w.c]} · ${i.f}`); }); });
    const data = () => {
      const s2 = css("--surface-2");
      const colors = ids.map((id, k) => { if (k === 0) return css("--surface"); if (!id.includes("/")) return s2;
        const c = id.split("/")[0]; return rgba(css("--" + c.toLowerCase()), (0.2 + 0.45 * values[k]).toFixed(2)); });
      return [{ type: "treemap", ids, labels, parents, values, branchvalues: "remainder", customdata: tips, sort: false,
        marker: { colors, line: { width: 2, color: css("--surface") } }, textfont: { family: "Inter", color: css("--text") },
        hovertemplate: "<b>%{label}</b><br>%{customdata}<extra></extra>", tiling: { pad: 2 }, pathbar: { visible: false }, root: { color: "rgba(0,0,0,0)" } }];
    };
    body = plot("c_tree", data, { margin: { l: 2, r: 2, t: 2, b: 2 } }, { kind: "treemap",
      onTreeClick: p => { if (p && String(p.id).includes("/")) { const [c, w] = String(p.id).split("/"); openSearch(w, c); } },
      restyle: el => { const d = data()[0]; Plotly.restyle(el, { "marker.colors": [d.marker.colors], "marker.line.color": css("--surface"), "textfont.color": css("--text") }); } });
  } else {
    body = `<div class="cols" style="grid-template-columns: repeat(${W.length}, minmax(0, 1fr))">` + W.map(w =>
      `<div><h4><i class="dot b-${w.c.toLowerCase()}"></i>${LN[w.c]}</h4>${w.list.length ? bars(w.list.map(i => ({ ...i, tip: `${i.t} · ${i.f} · click to find reviews` })), "--" + w.c.toLowerCase()) : '<span class="muted">No data</span>'}</div>`).join("") + "</div>";
  }
  const sub = seg("wlab", [["Neg", `<i class="dot b-neg"></i>Negative`], ["Pos", `<i class="dot b-pos"></i>Positive`]], S.wlab, { tip: v => v === "Neg" ? "Words of negative reviews" : "Words of positive reviews" }) +
    seg("measure", [["tfidf", "TF-IDF"], ["dist", "Distinctive"], ["freq", "Count"]], S.measure) +
    (S.game >= 0 ? `<span class="term">${gtok(S.game, true)}${esc(D.games[S.game])}</span>` : "");
  return card({ id: "words", span: 7, title: "Word battle",
    info: `Top words of ${S.wlab === "Neg" ? "negative" : "positive"} reviews per language. TF-IDF = mean weight; Distinctive = words far more common in this class than the other, counted by reviews using them; Count = raw frequency. Click a word to open the reviews that use it.`,
    right: seg("words", [["bars", "Bars"], ["bubbles", "Bubbles"], ["treemap", "Treemap"]], S.words), sub, body });
}
function drawBubbles() {
  const svg = $("bub"); if (!svg) return;
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  const items = [];
  wordData().forEach(w => { const top = Math.max(...w.list.map(i => i.v)) || 1; w.list.forEach(i => items.push({ ...i, n: i.v / top })); });
  items.sort((a, b) => b.n - a.n);
  let scale = Math.sqrt(0.5 * W * H / items.reduce((s, i) => s + Math.PI * i.n, 0));
  for (let tries = 0; tries < 8; tries++) {
    const placed = []; let ok = true;
    for (const it of items) {
      it.r = Math.max(12, scale * Math.sqrt(it.n));
      let done = false;
      for (let a = 0; a < 2400 && !done; a++) {
        const ang = a * 0.21, rad = a * 0.55;
        const x = W / 2 + rad * Math.cos(ang) * (W / H), y = H / 2 + rad * Math.sin(ang);
        if (x - it.r < 2 || x + it.r > W - 2 || y - it.r < 2 || y + it.r > H - 2) continue;
        if (placed.every(p => Math.hypot(p.x - x, p.y - y) >= p.r + it.r + 3)) { it.x = x; it.y = y; placed.push(it); done = true; }
      }
      if (!done) { ok = false; break; }
    }
    if (ok) break;
    scale *= 0.88;
  }
  const f = rem();
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = items.filter(i => i.x !== undefined).map(i => {
    const c = css("--" + i.lang.toLowerCase());
    const fs = Math.max(f * 0.62, Math.min(f * 0.95, i.r * 0.42));
    const label = i.t.length * fs * 0.55 > i.r * 1.9 ? i.t.slice(0, Math.max(3, Math.floor(i.r * 1.9 / (fs * 0.55)))) + "…" : i.t;
    return `<g data-word="${esc(i.t)}" data-wl="${i.lang}" data-tip="${esc(LN[i.lang] + " · " + i.t + " · " + i.f)}"><circle cx="${i.x.toFixed(1)}" cy="${i.y.toFixed(1)}" r="${i.r.toFixed(1)}" fill="${rgba(c, 0.22)}" stroke="${c}"/>
      <text x="${i.x.toFixed(1)}" y="${i.y.toFixed(1)}" font-size="${fs.toFixed(1)}">${esc(label)}</text></g>`;
  }).join("");
  svg.querySelectorAll("g[data-word]").forEach(el => el.onclick = () => openSearch(el.dataset.word, el.dataset.wl));
}
function lengthCard() {
  const data = [];
  const scope = langs();
  const cur = rows();
  const cap = quant(cur.map(r => r[4]), 0.97) || 100;
  // box view: axis ends just above the highest whisker, so the boxes fill the card (outlier dots hidden)
  let fence = 0;
  for (const c of scope) { const w = rows(c).map(r => r[4]); const q1 = quant(w, 0.25), q3 = quant(w, 0.75);
    fence = Math.max(fence, Math.min(Math.max(...w, 0), q3 + 1.5 * (q3 - q1))); }
  for (const c of scope) {
    const all = rows(c).map(r => r[4]);
    const col = css("--" + c.toLowerCase());
    if (S.len === "hist") data.push({ type: "histogram", name: c, x: all, opacity: 0.6, marker: { color: col }, xbins: { size: 10 },
      hovertemplate: c + ": %{y} reviews · %{x} words<extra></extra>" });
    else if (S.len === "violin") { const w = all.filter(v => v <= cap);
      data.push({ type: "violin", name: c, y: w, x: w.map(() => c), line: { color: col, width: 2 }, fillcolor: rgba(col, 0.25),
        box: { visible: true, fillcolor: css("--surface"), line: { color: col } }, meanline: { visible: false }, points: false, spanmode: "hard", width: 0.8, hoverinfo: "y+name" }); }
    else { const q1 = quant(all, 0.25), md = median(all), q3 = quant(all, 0.75), iqr = q3 - q1;
      const inside = all.filter(v => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
      const lf = Math.min(...inside), uf = Math.max(...inside);
      data.push({ type: "box", name: c, x: [c], q1: [q1], median: [md], q3: [q3], lowerfence: [lf], upperfence: [uf],
        marker: { color: col }, line: { color: col, width: 2.5 }, fillcolor: rgba(col, 0.25), width: 0.55,
        hovertemplate: `${c} · median ${md} words<br>middle 50%: ${q1}–${q3} words<br>typical range: ${lf}–${uf} words<extra></extra>` }); }
  }
  const top = S.len === "box" ? fence * 1.08 : cap * 1.03;
  const layout = S.len === "hist"
    ? { barmode: "overlay", bargap: 0.05, showlegend: scope.length > 1, legend: { orientation: "h", x: 1, xanchor: "right", y: 1.02, yanchor: "bottom" },
        xaxis: { range: [0, cap], title: { text: "words per review" } }, yaxis: { title: { text: "reviews" } } }
    : { yaxis: { range: [0, top], title: { text: "words per review" }, tickfont: { family: "JetBrains Mono" } }, xaxis: { tickfont: { family: "Inter" } }, violinmode: "group" };
  const mp = median(cur.filter(r => r[3]).map(r => r[4])), mn = median(cur.filter(r => !r[3]).map(r => r[4]));
  const rage = mp ? mn / mp : 0;
  const chip = `<span class="rage" data-tip="Rage meter: negative reviews have a median of ${Math.round(mn)} words vs ${Math.round(mp)} for positive reviews in this filter, ${rage.toFixed(1)}× longer.">${icon("flame")}Rage <b>×${rage.toFixed(1)}</b></span>`;
  return card({ id: "length", span: 5, title: "Review length",
    info: "Words per review for each language. Box: line = median, box = middle 50% of reviews, whiskers = typical range (very long outlier reviews are not drawn). Violin and Histogram are capped at the 97th percentile. Click a language to filter. " + (D.insights.nlp[0] || ""),
    right: seg("len", [["box", "Box"], ["violin", "Violin"], ["hist", "Histogram"]], S.len),
    sub: chip, body: plot("c_len", data, layout, { onClick: p => { const c = p.data && p.data.name; if (LANGS.includes(c)) setLang(c); } }) });
}
function modelAvgs() {
  const ms = D.models.metrics.filter(m => S.lang === "ALL" || m.lang === S.lang);
  const out = {};
  for (const n of MODELS) { const sub = ms.filter(m => m.model === n);
    out[n] = { acc: mean(sub.map(m => m.acc)), prec: mean(sub.map(m => m.prec)), rec: mean(sub.map(m => m.rec)), f1: mean(sub.map(m => m.f1)), cv: mean(sub.map(m => m.cv)) }; }
  return out;
}
function loadoutCard() {
  const A = modelAvgs();
  const best = MODELS.reduce((b, n) => A[n].f1 > A[b].f1 ? n : b, MODELS[0]);
  const showVader = S.lang === "ALL" || S.lang === "EN";
  const lo = 0.5, w = v => Math.max(0, (v - lo) / (1 - lo) * 100);
  let body;
  if (S.load === "radar") {
    const th = ["Accuracy", "Precision", "Recall", "Macro F1", "CV F1"], keys = ["acc", "prec", "rec", "f1", "cv"];
    const all = MODELS.flatMap(n => keys.map(k => A[n][k]));
    const rlo = Math.floor((Math.min(...all) - 0.02) * 50) / 50, rhi = Math.ceil((Math.max(...all) + 0.01) * 50) / 50;
    const dash = ["dot", "solid", "dash", "dashdot"];
    const data = MODELS.map((n, i) => ({ type: "scatterpolar", name: SHORT[n], r: [...keys, keys[0]].map(k => A[n][k]), theta: [...th, th[0]],
      mode: "lines+markers", line: { width: n === S.cm ? 3 : 1.5, dash: n === S.cm ? "solid" : dash[i] }, marker: { size: n === S.cm ? 7 : 5 },
      fill: n === S.cm ? "toself" : "none", hovertemplate: SHORT[n] + " · %{theta}: %{r:.3f}<extra></extra>" }));
    body = plot("c_radar", data, { showlegend: true, legend: { orientation: "h", x: 0.5, xanchor: "center", y: -0.05 }, margin: { l: 30, r: 30, t: 18, b: 24 },
      polar: { bgcolor: "rgba(0,0,0,0)", radialaxis: { range: [rlo, rhi], tickfont: { family: "JetBrains Mono", size: Math.round(rem() * 0.65) }, angle: 90, tickangle: 90 },
               angularaxis: { tickfont: { family: "Inter", size: Math.round(rem() * 0.75) } } } },
      { kind: "polar", onClick: p => { const n = MODELS[p.curveNumber]; if (n) setModel(n); },
        restyle: el => { MODELS.forEach((n, i) => Plotly.restyle(el, { "line.color": n === S.cm ? css("--accent") : css("--text-muted"),
          "marker.color": n === S.cm ? css("--accent") : css("--text-muted"), fillcolor: rgba(css("--accent"), 0.15) }, [i])); } });
  } else {
    body = `<div class="loadout">` + MODELS.map(n => {
      const a = A[n];
      const stat = (lab, v, k) => `<div class="stat"><span>${lab}</span><span class="tr"><span style="width:${w(v)}%"></span>${k === "f1" && showVader ? `<i class="npc" style="left:${w(D.vader)}%" data-tip="NPC · VADER lexicon baseline, English macro F1 ${D.vader.toFixed(3)}"></i>` : ""}</span><span class="v">${v.toFixed(3)}</span></div>`;
      return `<div class="wpn${n === best ? " mvp" : ""}${n === S.cm ? " sel" : ""}" data-model="${esc(n)}" tabindex="0" role="button" data-tip="${esc(n)} · click to load its scoreboard">
        <div class="hd"><b>${SHORT[n]}</b>${n === best ? `<span class="mvpb">${icon("crown")}MVP</span>` : ""}<span class="f1">${num("f1" + SHORT[n], a.f1, "f3")}</span></div>
        ${stat("ACC", a.acc)}${stat("PREC", a.prec)}${stat("REC", a.rec)}${stat("F1", a.f1, "f1")}</div>`;
    }).join("") + "</div>";
  }
  return card({ id: "loadout", span: 5, title: "Loadout",
    info: `The four models, ${S.lang === "ALL" ? "averaged over EN, FR and DE" : "for " + LN[S.lang]} on the hidden 20% test set. Stat bars start at 0.50. Crown = best macro F1 (MVP).${showVader ? ` Dashed line = NPC: the VADER lexicon baseline (English macro F1 ${D.vader.toFixed(3)}).` : ""} ${D.insights.models[0] || ""}`,
    right: seg("load", [["cards", "Cards", "grid"], ["radar", "Radar", "radar"]], S.load) +
      `<button class="icon-btn sm" id="fullStats" data-tip="Full stats" aria-label="Full stats">${icon("table")}</button>`, body });
}
function scoreCard() {
  const cm = [[0, 0], [0, 0]];
  for (const c of langs()) { const one = D.models.cm[`${S.cm}|${c}`]; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) cm[i][j] += one[i][j]; }
  const total = cm[0][0] + cm[0][1] + cm[1][0] + cm[1][1];
  const names = [["True negative", "Complaint missed"], ["False alarm", "True positive"]];
  const cell = (i, j) => { const rt = cm[i][0] + cm[i][1];
    return `<div class="sc ${i === j ? "ok" : "bad"}" data-tip="${names[i][j]}: ${int(cm[i][j])} reviews, ${pct(cm[i][j] / Math.max(rt, 1))} of the actual ${i ? "positive" : "negative"} row">
      <span class="big">${num(`cm${i}${j}`, cm[i][j])}</span><span class="nm">${names[i][j]}</span><span class="pc">${pct(cm[i][j] / Math.max(rt, 1))}</span></div>`; };
  const body = `<div class="score"><div></div><div class="h"><i class="dot b-neg"></i>PREDICTED NEGATIVE</div><div class="h"><i class="dot b-pos"></i>PREDICTED POSITIVE</div>
      <div class="h y">ACTUAL<br>NEGATIVE</div>${cell(0, 0)}${cell(0, 1)}<div class="h y">ACTUAL<br>POSITIVE</div>${cell(1, 0)}${cell(1, 1)}</div>`;
  return card({ id: "score", span: 4, title: "Scoreboard",
    info: `Confusion matrix of ${S.cm} on the test set (${S.lang === "ALL" ? "EN + FR + DE" : LN[S.lang]}). Green = correct, red = mistakes. Negative = KO, positive = GG. ${pct((cm[0][0] + cm[1][1]) / Math.max(total, 1))} of ${int(total)} test reviews right.`,
    right: seg("cm", MODELS.map(n => [n, SHORT[n]]), S.cm),
    sub: `<span class="lc">${icon("target")}${num("acc", (cm[0][0] + cm[1][1]) / Math.max(total, 1), "pct1")} of ${int(total)}</span>`, body });
}
function misList() { return D.mistakes.filter(m => S.lang === "ALL" || m.lang === S.lang); }
function misplayCard() {
  const list = misList();
  let body;
  if (!list.length) body = empty("No saved misplays for this language.");
  else {
    const m = list[S.mis % list.length];
    const chip = (t, cls) => `<span class="term"><i class="dot b-${cls}"></i>${esc(t)}</span>`;
    body = `<div class="misplay">
      <div class="row"><span class="kick">TRUE</span>${sentPill(m.true === "Positive")}<span class="arrow">${icon("right")}</span><span class="kick">PREDICTED</span>${sentPill(m.pred === "Positive")}
        <span class="conf" data-tip="Model confidence in its wrong answer">${pct(m.conf, 0)}</span></div>
      <div class="row">${langChip(m.lang)}<span class="term"><i class="dot c-g${gslot(D.games.indexOf(m.game) >= 0 ? D.games.indexOf(m.game) : 0)}"></i>${esc(m.game)}</span></div>
      <div class="tx" data-mis="${m.id}" tabindex="0" role="button" data-tip="Open in the inspector">${esc(m.text)}</div>
      <div class="why"><span class="kick">MISLED BY</span><div class="row">${m.misled.slice(0, 4).map(t => chip(t, m.pred === "Positive" ? "pos" : "neg")).join("") || '<span class="muted">no single word</span>'}</div></div>
      ${m.missed.length ? `<div class="why"><span class="kick">IGNORED</span><div class="row">${m.missed.slice(0, 4).map(t => chip(t, m.true === "Positive" ? "pos" : "neg")).join("")}</div></div>` : ""}
      <div class="nav"><button class="icon-btn sm" data-mis-step="-1" aria-label="Previous misplay">${icon("left")}</button>
        <span class="mono muted" style="font-size:.78rem">${(S.mis % list.length) + 1} / ${list.length}</span>
        <button class="icon-btn sm" data-mis-step="1" aria-label="Next misplay">${icon("right")}</button></div></div>`;
  }
  return card({ id: "misplay", span: 3, title: "Misplays",
    info: "The most confident wrong predictions of Logistic Regression. Misled by = words that pushed it to the wrong side; Ignored = words of the true sentiment it gave too little weight. Click the text to inspect it. " + (D.insights.models[1] || ""),
    body });
}
function fullStats() {
  const best = {};
  for (const m of D.models.metrics) if (!best[m.lang] || m.f1 > best[m.lang].f1) best[m.lang] = m;
  const trs = D.models.metrics.map(m => `<tr class="${best[m.lang] === m ? "best" : ""}"><td>${esc(m.model)}</td><td>${langChip(m.lang)}</td>
      <td class="n">${m.acc.toFixed(3)}</td><td class="n">${m.prec.toFixed(3)}</td><td class="n">${m.rec.toFixed(3)}</td><td class="n">${m.f1.toFixed(3)}</td><td class="n">${m.cv.toFixed(3)}</td></tr>`).join("")
    + `<tr class="npc"><td>VADER lexicon (NPC baseline)</td><td>${langChip("EN")}</td><td class="n">–</td><td class="n">–</td><td class="n">–</td><td class="n">${D.vader.toFixed(3)}</td><td class="n">–</td></tr>`;
  $("modal").innerHTML = `<div class="sheet" role="dialog" aria-label="Full stats"><header>${icon("table")}<b>Full stats</b><span class="muted" style="font-size:.8rem">hidden 20% test set · bold = best per language</span>
      <span class="grow" style="flex:1"></span><button class="icon-btn sm" id="mClose" aria-label="Close">${icon("x")}</button></header>
    <div class="body"><table><thead><tr><th>Model</th><th>Lang</th><th class="n">Accuracy</th><th class="n">Precision</th><th class="n">Recall</th><th class="n">Macro F1</th><th class="n">CV F1</th></tr></thead><tbody>${trs}</tbody></table></div></div>`;
  $("modal").classList.add("on");
  $("mClose").onclick = closeModal;
  $("mClose").focus();
}
function closeModal() { $("modal").classList.remove("on"); }

/* ================= PLAY ================= */
function zonePlay() {
  const p = S.pred;
  const wc = words(p.text);
  const okText = wc >= 3;
  const input = card({ id: "input", span: 7, title: "Your review", exp: false,
    info: "Type or paste one Steam review. The model for the chosen language scores it; the dice loads a random real review from the dataset.",
    right: seg("pred.lang", LANGS.map(c => [c, `<i class="dot b-${c.toLowerCase()}"></i>${c}`]), p.lang) +
      `<button class="icon-btn" id="dice" data-tip="Random review from the dataset" aria-label="Random review">${icon("dice")}</button>`,
    bodyStyle: "display:flex; flex-direction:column; gap:.6rem",
    body: `<div class="editor"><div class="hl" id="hl"></div><textarea id="ptext" spellcheck="false" placeholder="Write a review in ${LN[p.lang]}…">${esc(p.text)}</textarea></div>
      <div style="display:flex; align-items:center; gap:.6rem"><span class="hint" id="hint">${okText ? `${icon("check")}${wc} words` : `${icon("info")}Write at least 3 words`}</span>
        <span class="grow" style="flex:1"></span><span class="kbd">Ctrl + Enter</span></div>
      <div style="display:flex; gap:.6rem"><button class="btn primary" id="pbtn" style="flex:1" ${okText && !p.busy ? "" : "disabled"}>${icon("zap")}${p.busy ? "PREDICTING…" : "PREDICT"}</button>
        <button class="btn ghost" id="pclear">Clear</button></div>` });

  const res = p.res && p.res.ok ? p.res : null;
  const lr = res ? res.models.find(m => m.model === "Logistic Regression") : null;
  const hist = `<div class="history"><span class="kick" style="margin-right:.3rem">LAST 5</span>${Array.from({ length: 5 }, (_, i) => {
    const h = p.hist[i]; return h ? `<span class="wl ${h === "W" ? "w" : "l"}" data-tip="${h === "W" ? "W = positive (GG)" : "L = negative (KO)"}">${h}</span>` : `<span class="wl e">–</span>`; }).join("")}</div>`;
  let rbody;
  if (p.busy) rbody = `<div class="skel" style="border:0; padding:0; flex:1"><i class="w4"></i><i class="blk"></i></div>` + hist;
  else if (p.res && !p.res.ok) rbody = `<div class="empty" style="position:relative; flex:1">${icon("alert")}<span>${esc(p.res.message)}</span></div>` + hist;
  else if (!res) rbody = `<div class="empty" style="position:relative; flex:1">${icon("zap")}<span>Your match result lands here</span></div>` + hist;
  else {
    const pp = lr.p_pos, posv = lr.label === "Positive", conf = Math.max(pp, 1 - pp);
    const C = 2 * Math.PI * 46;
    rbody = `<div class="mr${p.fresh ? " slideup" : ""}">
        <svg class="gauge" viewBox="0 0 120 120" data-tip="Logistic Regression confidence ${pct(conf, 1)}"><circle class="bg" cx="60" cy="60" r="46" fill="none" stroke-width="11"/>
          <circle cx="60" cy="60" r="46" fill="none" stroke-width="11" stroke-linecap="round" style="stroke:var(--${posv ? "pos" : "neg"})"
            stroke-dasharray="${(conf * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/>
          <text x="60" y="56" font-size="21">${pct(conf, 0)}</text><text class="s" x="60" y="78" font-size="9.5">CONFIDENCE</text></svg>
        <div class="mrside">
          <span class="res b-${posv ? "pos" : "neg"}">${posv ? "GG · POSITIVE" : "KO · NEGATIVE"}</span>
          <span class="hint">${langChip(res.lang)} Logistic Regression · ${LN[res.lang]} model</span>
          <div class="pbars">
            <div class="pb"><span><i class="dot b-pos"></i>Positive</span><span class="tr"><span class="b-pos" style="width:${(pp * 100).toFixed(1)}%"></span><i class="th"></i></span><b class="mono">${pp.toFixed(3)}</b></div>
            <div class="pb"><span><i class="dot b-neg"></i>Negative</span><span class="tr"><span class="b-neg" style="width:${((1 - pp) * 100).toFixed(1)}%"></span><i class="th"></i></span><b class="mono">${(1 - pp).toFixed(3)}</b></div>
            <span class="hint">Class probability · dashed line = 0.50 decision threshold</span>
          </div></div></div>` + hist;
  }
  const result = card({ id: "result", span: 5, title: "Match result", cls: "result", style: res ? `--lt: var(--${res.lang.toLowerCase()}-t)` : "",
    info: "Verdict of the Logistic Regression model (macro F1 0.824, the integrated model). The gauge shows its confidence. Last 5 = your recent predictions: W = positive (GG), L = negative (KO).",
    body: rbody });

  let vbody, agree = "";
  if (!res) vbody = `<div class="empty">${icon("eye")}<span>Four models vote here</span></div>`;
  else {
    const maj = res.models.filter(m => m.label === lr.label).length;
    agree = `<span class="agree" data-tip="${maj} of 4 models agree with the Logistic Regression verdict">${maj}/4</span>`;
    const probs = res.models.filter(m => m.p_pos !== null).map(m => m.p_pos);
    const posVotes = res.models.filter(m => m.label === "Positive").length;
    vbody = `<div class="vote">` + res.models.map(m => `<div class="vrow" data-tip="${esc(m.model)}: ${m.label}${m.p_pos === null ? " (linear margin, no probability)" : ` · P(positive) ${m.p_pos.toFixed(3)}`}">
        <span>${SHORT[m.model]}</span>${m.p_pos === null ? `<span class="na">no probability</span>` : `<span class="tr"><span style="width:${m.p_pos * 100}%"></span></span>`}
        ${sentPill(m.label === "Positive")}</div>`).join("") + `<span class="legend2"><span><i class="dot b-pos"></i>P(positive)</span><span><i class="dot b-neg"></i>P(negative)</span></span>
      <div class="vsum"><div><span class="kick">MAJORITY</span><b>${Math.max(posVotes, 4 - posVotes)} of 4 ${posVotes >= 2 ? "positive" : "negative"}</b></div>
        <div><span class="kick">MEAN P(POSITIVE)</span><b class="mono">${mean(probs).toFixed(3)}</b><span class="muted" style="font-size:.7rem"> of ${probs.length} models</span></div></div></div>`;
  }
  const vote = card({ id: "vote", span: 3, title: "Model vote", info: "How each of the four trained models classifies the same text.", right: agree, body: vbody });

  let tbody;
  if (!res) tbody = `<div class="empty">${icon("swap")}<span>Words that pushed the verdict</span></div>`;
  else if (!res.tokens.length) tbody = `<div class="empty">${icon("alert")}<span>No word is in the model vocabulary</span></div>`;
  else {
    const top = Math.max(...res.tokens.map(t => Math.abs(t.push)), 1e-6);
    const sp = res.tokens.filter(t => t.push > 0).reduce((a, t) => a + t.push, 0), sn = res.tokens.filter(t => t.push < 0).reduce((a, t) => a + t.push, 0);
    tbody = `<div class="tokwrap"><div class="toklist">` + res.tokens.slice(0, 10).map(t => { const w = Math.abs(t.push) / top * 100;
      return `<div class="dv" data-term="${esc(t.term)}" data-tip="${esc(t.term)} · TF-IDF ${t.tfidf.toFixed(3)} × weight = ${t.push > 0 ? "+" : ""}${t.push.toFixed(3)}">
        <span class="t">${esc(t.term)}</span><span class="l">${t.push < 0 ? `<span class="b-neg" style="width:${w}%"></span>` : ""}</span>
        <span class="r">${t.push > 0 ? `<span class="b-pos" style="width:${w}%"></span>` : ""}</span><span class="v">${t.push > 0 ? "+" : ""}${t.push.toFixed(2)}</span></div>`; }).join("") + `</div>
      <div class="pushsum" data-tip="Sum of the word pushes shown above (the model also adds its intercept, so this is a guide, not the exact score)">
        <div><span class="kick">TO POSITIVE</span><b class="mono">+${sp.toFixed(2)}</b></div>
        <div><span class="kick">TO NEGATIVE</span><b class="mono">${sn.toFixed(2)}</b></div>
        <div><span class="kick">NET WORD PUSH</span><b class="mono">${sp + sn >= 0 ? "+" : ""}${(sp + sn).toFixed(2)}</b>${sentPill(sp + sn >= 0)}</div></div></div>`;
  }
  const tokens = card({ id: "tokens", span: 5, title: "Token push",
    info: "TF-IDF weight × Logistic Regression coefficient for each word. Right = pushes to positive, left = pushes to negative. Hover a word to find it in your text.",
    right: `<span class="legend2"><span><i class="dot b-neg"></i>Negative</span><span><i class="dot b-pos"></i>Positive</span></span>`, body: tbody });

  let nbody;
  if (!res) nbody = `<div class="empty">${icon("msg")}<span>Closest real reviews appear here</span></div>`;
  else if (!res.near.length) nbody = `<div class="empty">${icon("alert")}<span>No similar reviews</span></div>`;
  else nbody = `<div class="near">` + res.near.map(n => { const r = BY_ID.get(n.id); if (!r) return "";
    return `<div class="nc" data-id="${n.id}" tabindex="0" role="button" data-tip="Open in the inspector"><div class="meta" style="display:flex; gap:.3rem; align-items:center">
      <span class="mono" style="font-weight:700; font-size:.8rem">${n.score.toFixed(3)}</span>${sentPill(r[3])}${gtok(r[2], true)}</div><div class="tx">${esc(r[7])}</div></div>`; }).join("") + "</div>";
  const near = card({ id: "near", span: 4, title: "Nearest reviews", info: "The three dataset reviews with the highest TF-IDF cosine similarity to your text.", body: nbody });

  return { rows: "minmax(0, 1.08fr) minmax(0, 0.92fr)", html: input + result + vote + tokens + near };
}
function hlText(text, tokens) {
  const map = {};
  for (const t of tokens || []) for (const w of t.term.split(" ")) if (!(w in map)) map[w] = t.push >= 0 ? "p" : "n";
  return esc(text).replace(/[\p{L}\p{N}]+/gu, w => { const k = w.toLowerCase(); return map[k] ? `<mark class="${map[k]}" data-w="${esc(k)}">${w}</mark>` : w; }) + "\n";
}
function syncEditor() {
  const ta = $("ptext"), hl = $("hl"); if (!ta || !hl) return;
  const r = S.pred.res;
  hl.innerHTML = r && r.ok && r.text === ta.value ? hlText(ta.value, r.tokens) : esc(ta.value) + "\n";
  hl.scrollTop = ta.scrollTop;
}
function updatePredUI() {
  const wc = words(S.pred.text);
  const b = $("pbtn"); if (b) b.disabled = wc < 3 || S.pred.busy;
  const h = $("hint"); if (h) h.innerHTML = wc >= 3 ? `${icon("check")}${wc} words` : `${icon("info")}Write at least 3 words`;
  syncEditor();
}
function predict() {
  const ta = $("ptext"); if (ta) S.pred.text = ta.value;
  if (words(S.pred.text) < 3 || S.pred.busy) return;
  S.pred.busy = true; render();
  const text = S.pred.text, lang = S.pred.lang;
  callPy("predict", [text, lang], res => {
    S.pred.busy = false; res.text = text; S.pred.res = res;
    if (res.ok) {
      const lr = res.models.find(m => m.model === "Logistic Regression");
      S.pred.hist.unshift(lr.label === "Positive" ? "W" : "L"); S.pred.hist = S.pred.hist.slice(0, 5);
      unlock("first", "First match", "You ran your first prediction");
    }
    S.pred.fresh = true; render(); S.pred.fresh = false;
  });
}

/* ---------------- bridge to Python ---------------- */
let bridge = null;
function callPy(method, args, done, tries = 0) {
  if (!bridge && window.qt && tries < 40) { setTimeout(() => callPy(method, args, done, tries + 1), 100); return; }
  if (bridge && bridge[method]) bridge[method](...args, res => done(typeof res === "string" && res ? JSON.parse(res) : res));
  else if (window.BRIDGE_STUB && window.BRIDGE_STUB[method]) setTimeout(() => done(window.BRIDGE_STUB[method](...args)), 150);
  else done({ ok: false, message: "The model link is not ready yet. Try again in a second." });
}

/* ---------------- inspector drawer ---------------- */
function openInspector(id) {
  S.dr.open = true; $("drawer").classList.add("on"); $("scrim").classList.add("on"); $("drawer").setAttribute("aria-hidden", "false");
  if (id !== undefined && id !== null) { S.dr.tab = "rev"; inspect(id); }
  drawerAll();
  setTimeout(() => { const q = $("q"); if (q && id === undefined) q.focus(); }, 60);
}
function closeInspector() {
  if ($("drawer").contains(document.activeElement)) $("inspBtn").focus();
  S.dr.open = false; $("drawer").classList.remove("on"); $("scrim").classList.remove("on"); $("drawer").setAttribute("aria-hidden", "true");
}
function openSearch(word, lang) {
  S.dr.q = word; S.dr.lang = lang || "ALL"; S.dr.label = "ALL"; S.dr.tab = "rev";
  const hit = drawerHits()[0];
  openInspector(hit ? hit[0] : undefined);
}
function drawerHits() {
  const q = S.dr.q.trim().toLowerCase();
  return R.filter(r => (S.dr.lang === "ALL" || r[1] === S.dr.lang) && (S.game < 0 || r[2] === S.game) &&
    (S.dr.label === "ALL" || (S.dr.label === "Pos") === (r[3] === 1)) && (!q || r[7].toLowerCase().includes(q)));
}
function drawerAll() {
  $("q").value = S.dr.q;
  $("drTab").innerHTML = seg("dr.tab", [["rev", "Reviews", "msg"], ["own", "Own text", "zap"]], S.dr.tab);
  $("dLang").innerHTML = seg("dr.lang", [["ALL", "All"], ...LANGS.map(c => [c, `<i class="dot b-${c.toLowerCase()}"></i>${c}`])], S.dr.lang).replace(/^<div class="seg">|<\/div>$/g, "");
  $("dLabel").innerHTML = seg("dr.label", [["ALL", "All"], ["Pos", "Positive"], ["Neg", "Negative"]], S.dr.label).replace(/^<div class="seg">|<\/div>$/g, "");
  $("cLang").innerHTML = seg("dr.clang", LANGS.map(c => [c, `<i class="dot b-${c.toLowerCase()}"></i>${c}`]), S.dr.clang).replace(/^<div class="seg">|<\/div>$/g, "");
  $("drReviews").style.display = S.dr.tab === "rev" ? "flex" : "none";
  $("drOwn").style.display = S.dr.tab === "own" ? "flex" : "none";
  $("drawer").querySelectorAll("[data-seg]").forEach(b => b.onclick = () => {
    const k = b.dataset.seg.split(".")[1]; S.dr[k] = b.dataset.v; drawerAll(); });
  drawerList(); drawerSel(); drawerOwn();
}
function drawerList() {
  const hits = drawerHits();
  $("hits").textContent = `${int(hits.length)} reviews`;
  $("list").innerHTML = hits.slice(0, 80).map(r => `<div class="item${S.dr.sel === r[0] ? " on" : ""}" data-id="${r[0]}">
      <i class="dot b-${r[3] ? "pos" : "neg"}"></i><span class="c">${r[1]}</span><span class="s">${esc(r[7])}</span></div>`).join("")
    || `<div class="item"><span></span><span></span><span class="s muted">No reviews match.</span></div>`;
  $("list").querySelectorAll(".item[data-id]").forEach(el => el.onclick = () => inspect(+el.dataset.id));
}
function tokenBars(tokens) {
  if (!tokens) return `<div class="skel" style="border:0; padding:0"><i class="w7"></i><i class="w4"></i><i class="w7"></i></div>`;
  if (!tokens.length) return `<span class="muted">No word of this review is in the model vocabulary.</span>`;
  return bars(tokens.slice(0, 8).map(t => ({ t: t.term, v: t.tfidf, f: t.tfidf.toFixed(3), c: t.push >= 0 ? "--pos" : "--neg",
    tip: `${t.term} · TF-IDF ${t.tfidf.toFixed(3)} · pushes to ${t.push >= 0 ? "positive" : "negative"}` })), "--pos") +
    `<span class="legend2"><span><i class="dot b-pos"></i>pushes to positive</span><span><i class="dot b-neg"></i>pushes to negative</span></span>`;
}
function drawerSel() {
  const r = BY_ID.get(S.dr.sel);
  if (!r) { $("sel").innerHTML = `<span class="muted">Pick a review from the list, a chart or a card.</span>`; return; }
  $("sel").innerHTML = `<h5>Selected review <span class="mono">#${r[0]}</span></h5>
    <div class="meta">${langChip(r[1])}${sentPill(r[3], true)}<span class="term"><i class="dot c-g${gslot(r[2])}"></i>${esc(D.games[r[2]])}</span>
      <span class="term mono">${r[5]} h</span><span class="term mono">${int(r[6])} helpful</span></div>
    <div class="tx">${hlText(r[7], S.dr.tokens)}</div>
    <h5>TF-IDF token breakdown</h5>${tokenBars(S.dr.tokens)}`;
}
function drawerOwn() {
  const c = S.dr.own;
  if (!c) { $("own").innerHTML = `<span class="muted">The breakdown of your text appears here.</span>`; return; }
  if (!c.ok) { $("own").innerHTML = `<span class="muted">${esc(c.message)}</span>`; return; }
  const lr = c.models.find(m => m.model === "Logistic Regression");
  $("own").innerHTML = `<h5>Your text <span>${sentPill(lr.label === "Positive", true)} <b class="mono">${pct(Math.max(lr.p_pos, 1 - lr.p_pos), 0)}</b></span></h5>
    <div class="tx">${hlText(S.dr.ownText, c.tokens)}</div><h5>TF-IDF token breakdown</h5>${tokenBars(c.tokens)}`;
}
function inspect(id) {
  S.dr.sel = id; S.dr.tokens = null;
  S.seen.add(id);
  if (S.seen.size >= 10) unlock("ten", "Scout", "10 reviews inspected");
  if (S.dr.open) { drawerList(); drawerSel(); }
  callPy("inspect", [id], res => { if (S.dr.sel === id) { S.dr.tokens = (res && res.tokens) || []; if (S.dr.open) drawerSel(); } });
  setTimeout(() => { const el = $("list").querySelector(".item.on"); if (el) el.scrollIntoView({ block: "nearest" }); }, 0);
}

/* ---------------- achievements, tooltip ---------------- */
function unlock(key, title, sub) {
  if (S.ach.has(key)) return;
  S.ach.add(key);
  toast(title, sub, "trophy", "Achievement unlocked · ");
}
function toast(title, sub, ic = "check", pre = "") {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<span class="ic">${icon(ic)}</span><div><b>${esc(pre + title)}</b><small>${esc(sub)}</small></div>`;
  placeToasts();
  $("toasts").appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, 3600);
}
function placeToasts() {
  // show achievements in the empty middle of the top bar, so they never cover a card
  const t = $("toasts"), z = $("zones").getBoundingClientRect(), l = $("langSeg").getBoundingClientRect();
  const free = l.left - z.right - 24;
  if (free >= 250) { t.className = "toasts inhud"; t.style.left = (z.right + 12) + "px"; t.style.width = free + "px"; t.style.top = ""; }
  else { t.className = "toasts below"; t.style.left = ""; t.style.width = ""; }
}
const tip = { el: null, cur: null };
function showTip(target) {
  const text = target.getAttribute("data-tip"); if (!text) return;
  const t = tip.el; t.textContent = text; t.classList.add("on");
  const r = target.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
  let x = r.left + r.width / 2 - w / 2, y = r.bottom + 8;
  if (y + h > innerHeight - 6) y = r.top - h - 8;
  x = Math.max(6, Math.min(innerWidth - w - 6, x));
  t.style.left = x + "px"; t.style.top = y + "px";
}
function wireTips() {
  tip.el = $("tip");
  document.addEventListener("mouseover", e => { const t = e.target.closest("[data-tip]"); if (t !== tip.cur) { tip.cur = t; if (t) showTip(t); else tip.el.classList.remove("on"); } });
  document.addEventListener("focusin", e => { const t = e.target.closest("[data-tip]"); if (t) { tip.cur = t; showTip(t); } });
  document.addEventListener("focusout", () => { tip.cur = null; tip.el.classList.remove("on"); });
  document.addEventListener("scroll", () => tip.el.classList.remove("on"), true);
}

/* ---------------- export PNG (local) ---------------- */
function exportCard(id) {
  const el = $(id); if (!el) return;
  const name = `mfjw_${S.zone}_${id}_${S.lang.toLowerCase()}`;
  tip.el.classList.remove("on");
  if (bridge && bridge.exportPng) {
    const r = el.getBoundingClientRect();
    bridge.exportPng(name, r.left, r.top, r.width, r.height, path => { if (path) toast("Saved", path, "download"); });
    return;
  }
  const gd = el.querySelector(".js-plotly-plot");
  if (gd) { Plotly.downloadImage(gd, { format: "png", filename: name, scale: 2 }); toast("Saved", name + ".png", "download"); }
  else toast("Export", "PNG export of this card runs in the desktop app", "download");
}

/* ---------------- filters and theme ---------------- */
function setLang(c) { S.lang = S.lang === c ? "ALL" : c; S.twin = 0; S.mis = 0; render(); }
function setGame(g) { S.game = S.game === g ? -1 : g; S.twin = 0; render(); }
function setModel(n) { S.cm = n; S.anim = null; render(); }
function resetFilters() { S.lang = "ALL"; S.game = -1; S.twin = 0; S.mis = 0; render(); }
function theme() { return document.documentElement.getAttribute("data-theme"); }
let themeAngle = 0;
function setTheme(t, animate) {
  const html = document.documentElement;
  if (animate && !reduced()) { html.classList.add("theming"); setTimeout(() => html.classList.remove("theming"), 260); }
  html.setAttribute("data-theme", t);
  try { localStorage.setItem("mfjw-theme", t); } catch (e) { /* storage blocked: keep for this session */ }
  const b = $("themeBtn"), svg = b.querySelector("svg");
  if (animate && svg && !reduced()) { themeAngle += 90; svg.style.transform = `rotate(${themeAngle}deg)`; setTimeout(() => themeIcon(), 100); } else themeIcon();
  retheme();
  if (bridge && bridge.setBackground) bridge.setBackground(css("--bg"));
}
function themeIcon() {
  const b = $("themeBtn"), dark = theme() === "dark";
  const svg = b.querySelector("svg");
  if (svg) svg.innerHTML = window.ICONS[dark ? "sun" : "moon"]; else b.innerHTML = icon(dark ? "sun" : "moon");
  if (svg) svg.style.transform = `rotate(${themeAngle}deg)`;
  b.setAttribute("data-tip", dark ? "Light theme · T" : "Dark theme · T");
  b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
}

/* ---------------- render ---------------- */
let postRender = [];
function hud() {
  $("zones").innerHTML = ZONES.map(([id, label, ic], i) => `<button class="pill${S.zone === id ? " on" : ""}" data-zone="${id}" data-tip="${label} · ${i + 1}">${icon(ic)}${label}</button>`).join("");
  $("zones").querySelectorAll("[data-zone]").forEach(b => b.onclick = () => setZone(b.dataset.zone));
  $("langSeg").innerHTML = seg("lang", [["ALL", "ALL"], ...LANGS.map(c => [c, `<i class="dot b-${c.toLowerCase()}"></i>${c}`])], S.lang).replace(/^<div class="seg">|<\/div>$/g, "");
  $("langSeg").querySelectorAll("button").forEach(b => b.onclick = () => { S.lang = b.dataset.v; S.twin = 0; S.mis = 0; render(); });
  $("games").innerHTML = D.games.map((g, i) => gtok(i, false, `role="button" tabindex="0" data-game="${i}"`).replace('class="tok', `class="tok${S.game === i ? " on" : ""}`)).join("");
  $("games").classList.toggle("dim", S.game >= 0);
  $("games").querySelectorAll("[data-game]").forEach(b => { b.onclick = () => setGame(+b.dataset.game);
    b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setGame(+b.dataset.game); } }; });
  $("reset").hidden = S.lang === "ALL" && S.game < 0;
}
function setZone(z) { if (S.zone === z) return; S.zone = z; S.anim = null; render(true); }
function render(zoneChange) {
  hud();
  pending = []; postRender = [];
  const built = { arena: zoneArena, lab: zoneLab, play: zonePlay }[S.zone]();
  const st = $("stage");
  st.style.gridTemplateRows = built.rows;
  st.innerHTML = built.html;
  if (zoneChange) { st.classList.remove("enter"); void st.offsetWidth; st.classList.add("enter"); }
  wireCommon(st);
  drawCharts();
  postRender.forEach(f => f());
  animateNums(st);
  if (S.zone === "play") wirePlay();
  S.anim = null;
}
function wireCommon(root) {
  root.querySelectorAll("[data-seg]").forEach(b => b.onclick = () => {
    const k = b.dataset.seg, v = b.dataset.v;
    if (k === "pred.lang") { S.pred.lang = v; const ta = $("ptext"); if (ta) S.pred.text = ta.value; }
    else if (k === "cm") S.cm = v;
    else { S[k] = v; S.anim = (b.closest(".card") || {}).id || null; }
    if (k === "lang") S.anim = null;
    render();
  });
  root.querySelectorAll("[data-lang]").forEach(el => { el.onclick = () => setLang(el.dataset.lang); el.onkeydown = e => { if (e.key === "Enter") setLang(el.dataset.lang); }; });
  root.querySelectorAll(".gc[data-game], .hc[data-game]").forEach(el => { el.onclick = () => setGame(+el.dataset.game); el.onkeydown = e => { if (e.key === "Enter") setGame(+el.dataset.game); }; });
  root.querySelectorAll("[data-model]").forEach(el => { el.onclick = () => setModel(el.dataset.model); el.onkeydown = e => { if (e.key === "Enter") setModel(el.dataset.model); }; });
  root.querySelectorAll(".tc[data-id], .nc[data-id]").forEach(el => { el.onclick = () => openInspector(+el.dataset.id); el.onkeydown = e => { if (e.key === "Enter") openInspector(+el.dataset.id); }; });
  root.querySelectorAll(".bar[data-word]").forEach(el => el.onclick = () => openSearch(el.dataset.word, el.dataset.wl));
  root.querySelectorAll("[data-mis]").forEach(el => { const go = () => { const id = +el.dataset.mis; unlock("mis", "Misplay found", "You inspected a wrong prediction"); if (id >= 0) openInspector(id); else openSearch(el.textContent.slice(0, 40)); };
    el.onclick = go; el.onkeydown = e => { if (e.key === "Enter") go(); }; });
  root.querySelectorAll("[data-mis-step]").forEach(el => el.onclick = () => { const n = misList().length || 1; S.mis = (S.mis + +el.dataset.misStep + n) % n; S.anim = "misplay"; render(); });
  root.querySelectorAll("[data-twin]").forEach(el => el.onclick = () => stepTwin(+el.dataset.twin));
  root.querySelectorAll("[data-exp]").forEach(el => el.onclick = () => exportCard(el.dataset.exp));
  root.querySelectorAll("[data-reset]").forEach(el => el.onclick = resetFilters);
  const fs = root.querySelector("#fullStats"); if (fs) fs.onclick = fullStats;
}
function wirePlay() {
  const ta = $("ptext");
  ta.oninput = () => { S.pred.text = ta.value; updatePredUI(); };
  ta.onscroll = () => { $("hl").scrollTop = ta.scrollTop; };
  $("pbtn").onclick = predict;
  $("pclear").onclick = () => { S.pred.text = ""; S.pred.res = null; render(); $("ptext").focus(); };
  $("dice").onclick = () => {
    const pool = R.filter(r => r[1] === S.pred.lang && (S.game < 0 || r[2] === S.game) && r[4] >= 8 && r[4] <= 60);
    const r = pool[Math.floor(Math.random() * pool.length)];
    if (r) { S.pred.text = r[7]; S.pred.res = null; render(); }
  };
  document.querySelectorAll(".dv[data-term]").forEach(el => {
    const ws = el.dataset.term.toLowerCase().split(" ");
    el.onmouseenter = () => ws.forEach(w => document.querySelectorAll(`#hl mark[data-w="${CSS.escape(w)}"]`).forEach(m => m.classList.add("hot")));
    el.onmouseleave = () => document.querySelectorAll("#hl mark.hot").forEach(m => m.classList.remove("hot"));
  });
  syncEditor();
}

/* ---------------- start ---------------- */
function init() {
  $("reset").innerHTML = icon("reset"); $("reset").onclick = resetFilters;
  $("inspBtn").innerHTML = icon("panel"); $("inspBtn").onclick = () => S.dr.open ? closeInspector() : openInspector();
  $("drClose").innerHTML = icon("x"); $("drClose").onclick = closeInspector;
  $("qIcon").innerHTML = icon("search");
  $("scrim").onclick = closeInspector;
  $("themeBtn").innerHTML = icon(theme() === "dark" ? "sun" : "moon");
  $("themeBtn").onclick = () => setTheme(theme() === "dark" ? "light" : "dark", true);
  themeIcon();
  $("status").setAttribute("data-tip", `${int(R.length)} clean reviews · 12 trained models (4 × 3 languages) · no network used`);
  $("q").oninput = e => { S.dr.q = e.target.value; drawerList(); };
  $("cbtn").onclick = () => {
    const t = $("ctext").value.trim(); if (words(t) < 3) { toast("Inspector", "Write at least 3 words", "info"); return; }
    S.dr.ownText = t; S.dr.own = null; $("own").innerHTML = tokenBars(null);
    callPy("predict", [t, S.dr.clang], res => { S.dr.own = res; drawerOwn(); });
  };
  wireTips();
  document.addEventListener("keydown", ev => {
    const typing = /^(INPUT|TEXTAREA)$/.test((ev.target.tagName || "")) || ev.target.isContentEditable;
    if (ev.ctrlKey && ev.key === "Enter") { if (S.zone === "play") { ev.preventDefault(); predict(); } return; }
    if (ev.key === "Escape") { if ($("modal").classList.contains("on")) closeModal(); else if (S.dr.open) closeInspector(); return; }
    if (ev.ctrlKey && ["+", "-", "=", "0"].includes(ev.key)) { ev.preventDefault(); return; }
    if (typing || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if (ev.key === "1" || ev.key === "2" || ev.key === "3") setZone(ZONES[+ev.key - 1][0]);
    else if (ev.key === "i" || ev.key === "I") S.dr.open ? closeInspector() : openInspector();
    else if (ev.key === "t" || ev.key === "T") setTheme(theme() === "dark" ? "light" : "dark", true);
  });
  $("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };
  window.addEventListener("wheel", ev => { if (ev.ctrlKey) ev.preventDefault(); }, { passive: false });
  let rt = null;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { S.anim = null; render(); }, 180); });
  if (window.matchMedia) {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = e => { let saved = null; try { saved = localStorage.getItem("mfjw-theme"); } catch (x) { saved = null; } if (!saved) setTheme(e.matches ? "dark" : "light", true); };
    if (mq.addEventListener) mq.addEventListener("change", follow); else if (mq.addListener) mq.addListener(follow);
  }
  render(true);
  drawerAll();
  if (R.length) inspect((R.find(r => !r[3]) || R[0])[0]);
  startTwinTimer();
  if (bridge && bridge.setBackground) bridge.setBackground(css("--bg"));
}
function start() {
  let started = false;
  const go = () => { if (started) return; started = true; (document.fonts ? document.fonts.ready : Promise.resolve()).then(init); };
  if (window.qt && window.QWebChannel) {
    new QWebChannel(qt.webChannelTransport, ch => { bridge = ch.objects.bridge; go(); });
    setTimeout(go, 3000);
  } else go();
}
window.addEventListener("load", start);

