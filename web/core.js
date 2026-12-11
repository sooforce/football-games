/* Football Legacy core: helpers, storage, data, shared UI, profiles, badges, result cards, home and router.
   Plain JavaScript, no build step. Games register themselves in GAMES (games.js). */
"use strict";

const SITE_URL = "https://sooforce.github.io/football-games/";
const APP_NAME = "Football Legacy";
const LAUNCH = new Date(2026, 11, 1); // matchday 1 = 1 Dec 2026 (local time)
const TOP10_LIVES = 3;
const LINEUP_TRIES = 6;
const LINEUP_PASS = 8;

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");
const S = {};
const GAMES = {};

/* ---------- helpers ---------- */
function fold(s) {
  return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/ø/g, "o").replace(/Ø/g, "O").replace(/ß/g, "ss").replace(/[łŁ]/g, "l")
    .replace(/[đĐ]/g, "d").replace(/æ/g, "ae").replace(/ı/g, "i").toLowerCase();
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function h(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
function dayNumber(d = new Date()) {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((a - LAUNCH) / 86400000) + 1;
}
function toast(msg, tone = "", ms = 1900) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast " + tone;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), ms);
}
function share(text) {
  try { if (window.AndroidBridge && window.AndroidBridge.share) return window.AndroidBridge.share(text); } catch (e) { /* fall through */ }
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  const done = () => toast("Copied, paste it anywhere");
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => prompt("Copy this:", text));
  else prompt("Copy this:", text);
}
function shuffleSeeded(arr, seed) {
  const a = arr.slice();
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const rand = (n) => Math.floor(Math.random() * n);
const longDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const params = () => new URLSearchParams((location.hash.split("?")[1]) || "");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

/* ---------- icons ---------- */
const I = {
  dial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 17a9 9 0 0 1 18 0"/><path d="M12 17l4.5-6"/><circle cx="12" cy="17" r="1.6" fill="currentColor"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/></svg>',
  crest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M12 7.5l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z"/></svg>',
  missing: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8"/><path d="M12 17.2v.1"/></svg>',
  timeline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 12h18"/><circle cx="6" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="18" cy="12" r="2" fill="currentColor"/><path d="M6 6v3M12 15v3M18 6v3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>',
  android: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 9h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1v2.2a1.2 1.2 0 0 1-2.4 0V18h-3.2v2.2a1.2 1.2 0 0 1-2.4 0V18H7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zm-3 0.6a1.2 1.2 0 0 1 2.4 0v5a1.2 1.2 0 0 1-2.4 0zm13.6 0a1.2 1.2 0 0 1 2.4 0v5a1.2 1.2 0 0 1-2.4 0zM7.2 8a4.8 4.8 0 0 1 2.6-3.9l-.9-1.5a.4.4 0 0 1 .7-.4l.9 1.6a5.3 5.3 0 0 1 3 0l.9-1.6a.4.4 0 0 1 .7.4l-.9 1.5A4.8 4.8 0 0 1 16.8 8zm2.8-2.1a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2zm4 0a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 20V11M12 20V5M18 20v-6"/></svg>',
  lens: '<svg class="lens" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  bksp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
  thermo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/></svg>',
  shirtIcon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8.5 3L4 5 1.5 9l3 2.5L6 10.5V21h12V10.5l1.5 1 3-2.5L20 5l-4.5-2c-.7 1.6-2 2.5-3.5 2.5S9.2 4.6 8.5 3z"/></svg>',
  path: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 19h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>',
  updown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10l4-5 4 5M8 14l4 5 4-5"/></svg>',
  mask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/><path d="M11 7.5c.2-1 1.8-1 2 0 .1.6-.5 1-1 1.4V10"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/></svg>',
  vs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5l3 9 3-9M20 6.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.9 6 5 0 1.5-1.3 2.7-3.2 2.7-1.4 0-2.5-.6-3.1-1.6"/><path d="M4 19h16"/></svg>',
  badge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M8.5 13.5L7 22l5-3 5 3-1.5-8.5"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  swords: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>',
  trail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
  kit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8.5 3L4 5 1.5 9l3 2.5L6 10.5V21h12V10.5l1.5 1 3-2.5L20 5l-4.5-2c-.7 1.6-2 2.5-3.5 2.5S9.2 4.6 8.5 3z"/><path d="M10 3.8V21M14 3.8V21"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.5-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.5c2.5.2 4.4 1.9 5 4.5"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
};
const SHIRT = '<svg viewBox="0 0 50 46"><path class="shirt-body" stroke="rgba(0,0,0,.14)" stroke-width="1" d="M17 2 8 6 1 14l6 7 4-3v26h28V18l4 3 6-7-7-8-9-4c-2 4-5 6-8 6s-6-2-8-6z"/></svg>';
const PITCH_LINES = '<svg class="lines" viewBox="0 0 68 90" preserveAspectRatio="none" fill="none" stroke="rgba(255,255,255,.5)" stroke-width=".5"><rect x="2" y="2" width="64" height="86"/><path d="M14 88V72h40v16M25 88v-5h18v5"/><path d="M27 72a8 8 0 0 0 14 0"/><path d="M25 2a9 9 0 0 0 18 0"/><circle cx="34" cy="77.5" r=".6" fill="rgba(255,255,255,.6)"/></svg>';

/* ---------- storage ---------- */
const store = {
  key: "football-brain:v1",
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { this.data = {}; }
    for (const k of ["daily", "stats", "badges", "best"]) this.data[k] = this.data[k] || {};
    this.data.diff = this.data.diff || 2;
    if (this.data.coins == null) this.data.coins = 30;
    this.data.seen = this.data.seen || {};
    this.data.leagues = this.data.leagues || [];
    if (!this.data.device) this.data.device = Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.save();
    return this.data;
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* private mode */ } },
  daily(game, day) { return this.data.daily[`${game}:${day}`]; },
  setDaily(game, day, state) { this.data.daily[`${game}:${day}`] = state; this.save(); },
  stat(game) {
    return (this.data.stats[game] = this.data.stats[game] || { played: 0, wins: 0, streak: 0, best: 0, last: null, lastWin: null });
  },
  record(game, day, won) {
    const st = this.stat(game);
    if (st.last === day) return st;
    st.played++;
    st.last = day;
    if (won) {
      st.wins++;
      st.streak = st.lastWin === day - 1 ? st.streak + 1 : 1;
      st.lastWin = day;
      st.best = Math.max(st.best, st.streak);
    } else st.streak = 0;
    this.save();
    return st;
  },
};

/* ---------- data ---------- */
async function loadData() {
  const get = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  const [pl, t10, lu, hc, gr, lg] = await Promise.all(["players.json", "top10.json", "lineups.json", "hotcold.json", "grids.json", "legends.json"].map(get));
  S.players = pl.players;
  S.clubs = pl.clubs;
  S.byId = new Map();
  for (const p of S.players) {
    p.key = p.f || fold(p.n);
    p.tokens = p.key.split(/[\s\-']+/);
    S.byId.set(p.id, p);
  }
  S.top10 = t10;
  S.lineups = lu;
  // Careers and transfer trails load in the background so the first screen appears sooner.
  S.extraReady = fetch("data/extra.json").then((r) => r.json()).then((ex) => {
    for (const [id, e] of Object.entries(ex)) { const p = S.byId.get(+id); if (p) Object.assign(p, e); }
    S.extraLoaded = true;
  }).catch(() => { S.extraLoaded = false; });
  S.secrets = hc.secrets.filter((id) => S.byId.has(id));
  S.grids = gr;
  S.legends = lg;
  S.meta = await fetch("data/meta.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  await loadOverrides();
}
/* ---------- puzzle fixes from the admin page ----------
   Each row: game, ref (list index, player id or matchday), hidden_from (matchday) and patch (corrected data). */
async function loadOverrides() {
  const KEY = "football-legacy:overrides";
  let rows = null;
  const cfg = window.FB_CONFIG || {};
  if (cfg.supabaseUrl) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch(`${cfg.supabaseUrl}/rest/v1/puzzle_overrides?select=game,ref,hidden_from,patch`, { headers: { apikey: cfg.supabaseKey }, signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) { rows = await r.json(); try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) { /* ignore */ } }
    } catch (e) { /* offline or slow: use the last copy */ }
  }
  if (!rows) { try { rows = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { rows = []; } }
  S.ov = {};
  for (const r of rows) (S.ov[r.game] = S.ov[r.game] || {})[String(r.ref)] = r;
  applyPatches();
}
function applyPatches() {
  const lists = { top10: S.top10.lists, legends: S.legends.lists };
  for (const [game, arr] of Object.entries(lists)) {
    for (const [ref, r] of Object.entries(S.ov[game] || {})) {
      const L = arr[+ref];
      if (L && r.patch && Array.isArray(r.patch.answers)) L.answers = r.patch.answers;
      if (L && r.patch && r.patch.title) L.title = r.patch.title;
    }
  }
  for (const game of ["lineup", "missing"]) {
    for (const [ref, r] of Object.entries(S.ov[game] || {})) {
      const LU = S.lineups.lineups[+ref];
      if (LU && r.patch && r.patch.xi) for (const [i, fix] of Object.entries(r.patch.xi)) if (LU.xi[+i]) Object.assign(LU.xi[+i], fix);
    }
  }
}
/** Which puzzle a game shows on a given matchday (list index, line-up index, player id or seed).
    Games and the admin puzzle editor both use this, so they always agree. */
function dailyRef(game, day = dayNumber()) {
  switch (game) {
    case "top10": {
      const theme = THEMES[(weekNumber(day) - 1) % THEMES.length];
      const themed = S.top10.order.filter((i) => theme.test.test(S.top10.lists[i].title));
      return dailyIndex("top10", themed.length >= 3 ? themed : S.top10.order, day);
    }
    case "legends": return dailyIndex("legends", S.legends.order, day);
    case "lineup": return dailyIndex("lineup", S.lineups.order, day);
    case "missing": return dailyIndex("missing", shuffleSeeded(S.lineups.lineups.map((l, i) => [l, i]).filter(([l]) => l.d <= 2).map(([, i]) => i), 311), day);
    case "grid": { const L = S.grids.legacy; return L && day <= L.until ? L.idx : dailyIndex("grid", S.grids.order, day); }
    case "hotcold": return dailyIndex("hotcold", shuffleSeeded(secretPool(2), 7), day);
    case "whoami": return dailyIndex("whoami", shuffleSeeded(secretPool(2), 53), day);
    case "career": return dailyIndex("career", shuffleSeeded(careerPool(2), 31), day);
    case "transfer": return dailyIndex("transfer", shuffleSeeded(trailPool(2), 71), day);
    case "kits": return dailyIndex("kits", null, day, 5000 + day);
    case "timeline": return dailyIndex("timeline", null, day, 7000 + day);
  }
  return null;
}
/** Today's puzzle for a game. Puzzles hidden from the admin page are skipped from the day they're hidden.
    With no order (seeded games), returns the seed, or a different one when that day was hidden. */
function dailyIndex(game, order, day, seed) {
  const ov = (S.ov && S.ov[game]) || {};
  const hidden = (ref) => { const r = ov[String(ref)]; return !!(r && r.hidden_from != null && r.hidden_from <= day); };
  if (!order) return hidden(day) ? seed + 100000 : seed;
  const n = order.length;
  let pos = (((day - 1) % n) + n) % n;
  for (let k = 0; k < n && hidden(order[pos]); k++) pos = (pos + 1) % n;
  return order[pos];
}
/** Short label for a shirt on the pitch: the surname, keeping particles like "van" or "de". */
function shortName(name) {
  const w = String(name || "").trim().split(/\s+/);
  if (w.length < 2) return w[0] || "";
  let i = w.length - 1;
  while (i > 1 && /^(van|von|de|der|den|di|da|dos|das|del|la|le|ter|ten|mac|al|el)$/i.test(w[i - 1])) i--;
  return w.slice(i).join(" ");
}
/** The last complete season in the data, like "2024/25" (updated by the yearly data refresh). */
function lastSeason() { const y = (S.meta && S.meta.last_season) || 2024; return `${y}/${String(y + 1).slice(2)}`; }
function puzzleIndex(order, day) {
  const n = order.length;
  return order[(((day - 1) % n) + n) % n];
}
const clubName = (id) => S.clubs[id] || "Unknown club";
/** Runs fn now if careers and transfers have loaded, otherwise after they do. */
function withExtra(fn) {
  if (S.extraLoaded) return fn();
  app.innerHTML = skeletonPage();
  S.extraReady.then(() => { if (S.extraLoaded) fn(); else app.innerHTML = `<div class="loading">Couldn't load player careers. Check your connection.</div>`; });
}

/* ---------- loading placeholders ---------- */
function skeletonRows(n = 6) {
  return `<div class="skel-list" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => `<div class="skel skel-row" style="--w:${60 + ((i * 37) % 35)}%"></div>`).join("")}</div>`;
}
function skeletonPage() {
  return `<div class="skel-page" aria-busy="true" aria-label="Loading"><div class="skel skel-title"></div><div class="skel skel-line"></div><div class="skel skel-card"></div>${skeletonRows(4)}</div>`;
}

/* ---------- coins ---------- */
function updateCoins(bump) {
  const pill = $("#coinPill");
  if (!pill) return;
  $("span", pill).textContent = store.data.coins;
  pill.setAttribute("aria-label", `${store.data.coins} coins, open your profile`);
  if (bump) { pill.classList.remove("bump"); void pill.offsetWidth; pill.classList.add("bump"); }
}
function addCoins(n, why) {
  if (n <= 0) return;
  store.data.coins += n;
  store.save();
  updateCoins(true);
  if (why) setTimeout(() => toast(`+${n} coins: ${why}`, "good"), 500);
}
/** Spends coins if the player has enough. Returns true when spent. */
function spendCoins(n) {
  if (store.data.coins < n) { toast(`You need ${n} coins. Win daily puzzles to earn more.`, "bad"); return false; }
  store.data.coins -= n;
  store.save();
  updateCoins(true);
  return true;
}
function coinButton(label, cost, fn) {
  const b = h(`<button class="btn coin"><i></i><span>${esc(label)} (${cost})</span></button>`);
  b.onclick = () => { if (spendCoins(cost)) fn(); };
  return b;
}

/* ---------- tutorials ---------- */
function showTutorial(key) {
  const g = GAMES[key];
  if (!g || !g.howto) return;
  let i = 0;
  store.data.seen[key] = true;
  store.save();
  const { el, close } = sheet(`<div class="head"><div><h2>How to play ${esc(g.title)}</h2></div><button class="close" aria-label="Close">${I.close}</button></div><div class="tut"></div>`);
  function paint() {
    $(".tut", el).innerHTML = `<div class="howto-step" style="--game:${g.color}"><div class="big">${g.icon}</div><p>${esc(g.howto[i])}</p></div>
      <div class="steps-dots">${g.howto.map((_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</div>
      <div class="actions" style="justify-content:center"><button class="btn quiet" data-skip>Skip</button><button class="btn primary" data-next>${i < g.howto.length - 1 ? "Next" : "Let's play"}</button></div>`;
    $("[data-skip]", el).onclick = close;
    $("[data-next]", el).onclick = () => { if (i < g.howto.length - 1) { i++; paint(); } else close(); };
  }
  paint();
}

/* ---------- weekly themes ---------- */
const THEMES = [
  { name: "Premier League week", desc: "Today's Top 10 lists come from the Premier League.", test: /Premier League|Arsenal|Chelsea|Liverpool|Manchester|Tottenham/ },
  { name: "Champions League week", desc: "Today's Top 10 lists come from the Champions League.", test: /Champions League/ },
  { name: "La Liga week", desc: "Today's Top 10 lists come from La Liga.", test: /La Liga|Real Madrid|Barcelona|Atlético/ },
  { name: "Transfer week", desc: "Record fees, big signings and big sales in Top 10.", test: /transfer|signings|sales/i },
  { name: "Serie A week", desc: "Today's Top 10 lists come from Serie A.", test: /Serie A|Juventus|Milan|Inter|Napoli|Roma/ },
  { name: "Bundesliga week", desc: "Today's Top 10 lists come from the Bundesliga.", test: /Bundesliga|Bayern|Dortmund/ },
  { name: "Ligue 1 week", desc: "Today's Top 10 lists come from Ligue 1.", test: /Ligue 1|Paris/ },
];
const weekNumber = (day = dayNumber()) => Math.floor((day - 1) / 7) + 1;
const currentTheme = () => THEMES[(weekNumber() - 1) % THEMES.length];

/* ---------- difficulty (Practice only) ---------- */
const DIFF = { 1: "Easy", 2: "Normal", 3: "Hard" };
const diff = () => store.data.diff || 2;
/** Mystery players by difficulty: easy = the most famous. */
function secretPool(level) {
  const min = { 1: 900, 2: 650, 3: 400 }[level] ?? 650;
  const max = level === 3 ? 900 : Infinity;
  const ids = S.secrets.filter((id) => { const p = S.byId.get(id); return p.fm >= min && p.fm < max; });
  return ids.length ? ids : S.secrets;
}
function dailySecret(game) {
  return dailyRef(game, dayNumber());
}

/* ---------- practice puzzles, difficulty and challenge links ---------- */
const PR = {};
/** Returns the practice puzzle for a game. A challenge link (?p=) picks a specific puzzle. */
function practice(game, pick) {
  const q = params();
  const link = q.get("p");
  if (link && (!PR[game] || PR[game].link !== link)) {
    PR[game] = { key: decodeURIComponent(link), state: null, link,
      challenge: q.has("s") ? { score: q.get("s"), name: q.get("n") || "A friend", room: q.get("room") } : null };
  }
  if (!PR[game]) PR[game] = { key: pick(diff()), state: null };
  return PR[game];
}
function nextPractice(game) {
  if (game === "higherlower") { GAMES.higherlower.run = null; route(); return; }
  PR[game] = null;
  if (location.hash !== `#/${game}/practice`) location.hash = `#/${game}/practice`;
  else route();
}
function practiceBar(game) {
  const el = h(`<div class="diffbar"><span>Difficulty</span>${[1, 2, 3].map((d) => `<button data-d="${d}" class="${diff() === d ? "on" : ""}">${DIFF[d]}</button>`).join("")}</div>`);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-d]");
    if (!b) return;
    store.data.diff = +b.dataset.d;
    store.save();
    nextPractice(game);
  });
  return el;
}
function challengeBanner(game) {
  const c = PR[game] && PR[game].challenge;
  if (!c) return null;
  const txt = c.room ? `Head-to-head with ${c.name}. Same puzzle for both of you.` : `${c.name} scored ${c.score} on this one. Can you beat it?`;
  return h(`<div class="banner">${I.swords}<span>${esc(txt)}</span></div>`);
}
function challengeButton(game, key, scoreText) {
  return button("Challenge a friend", I.swords, "", () => {
    const name = isGuest() ? "A friend" : playerNick();
    const url = `${SITE_URL}#/${game}/practice?p=${encodeURIComponent(key)}&s=${encodeURIComponent(scoreText)}&n=${encodeURIComponent(name)}`;
    share(`I scored ${scoreText} on this ${GAMES[game].title} puzzle in ${APP_NAME}. Can you beat me?\n${url}`);
    award("challenger");
  });
}

/* ---------- shared UI ---------- */
function searchBox({ placeholder, onPick, filter, disabled }) {
  const wrap = h(`<div class="search">${I.lens}<input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}" ${disabled ? "disabled" : ""}><div class="results" hidden></div></div>`);
  const input = $("input", wrap);
  const box = $(".results", wrap);
  let items = [], sel = 0;
  function render() {
    const q = fold(input.value.trim());
    if (q.length < 2) { box.hidden = true; return; }
    const qt = q.split(/\s+/);
    items = [];
    for (const p of S.players) {
      if (filter && !filter(p)) continue;
      if (!qt.every((t) => p.tokens.some((w) => w.startsWith(t)) || p.key.includes(t))) continue;
      items.push([p.tokens.some((w) => w === qt[qt.length - 1]) ? 1 : 0, p.fm, p]);
    }
    items.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    items = items.slice(0, 7).map((x) => x[2]);
    sel = 0;
    box.innerHTML = items.length
      ? items.map((p, i) => `<button data-i="${i}" class="${i === sel ? "sel" : ""}"><span>${flagOf(p.nat)}</span><span class="nm">${esc(p.n)}</span><span class="meta">${esc(p.p2 || p.pos)}${p.by ? ", born " + p.by : ""}</span></button>`).join("")
      : `<button disabled><span></span><span class="meta">No player with that name in the database</span></button>`;
    box.hidden = false;
  }
  function pick(i) {
    const p = items[i];
    if (!p) return;
    input.value = "";
    box.hidden = true;
    onPick(p);
    const again = $(".search input");
    if (again) again.focus();
  }
  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, items.length - 1); e.preventDefault(); }
    else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); e.preventDefault(); }
    else if (e.key === "Enter") { pick(sel); e.preventDefault(); return; }
    else if (e.key === "Escape") { box.hidden = true; return; }
    else return;
    [...box.children].forEach((b, i) => b.classList.toggle("sel", i === sel));
  });
  box.addEventListener("mousedown", (e) => e.preventDefault());
  box.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) pick(+b.dataset.i); });
  input.addEventListener("blur", () => setTimeout(() => (box.hidden = true), 150));
  return wrap;
}
function modeSwitch(game, mode) {
  const el = h(`<div class="seg" role="tablist"><button role="tab" data-m="daily" class="${mode === "daily" ? "on" : ""}">Today's puzzle</button><button role="tab" data-m="practice" class="${mode === "practice" ? "on" : ""}">Practice</button></div>`);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) location.hash = `#/${game}${b.dataset.m === "practice" ? "/practice" : ""}`;
  });
  return el;
}
/** Standard top of every game screen: mode switch, difficulty, challenge banner. */
function gameTop(game, mode) {
  app.innerHTML = "";
  app.append(modeSwitch(game, mode));
  if (mode === "practice") {
    app.append(practiceBar(game));
    const b = challengeBanner(game);
    if (b) app.append(b);
    const c = PR[game] && PR[game].challenge;
    if (c && c.room && window.ONLINE) app.append(window.ONLINE.liveStrip(c.room));
  }
}
function question(game, color, title, sub, mode) {
  const key = Object.keys(GAMES).find((k) => GAMES[k].title === game);
  const kicker = mode === "daily" ? `${game}, matchday ${dayNumber()}` : mode === "weekly" ? `${game}, week ${weekNumber()}` : mode === "endless" ? game : `${game}, practice`;
  const el = h(`<header class="question" style="--game:${color}"><div class="kicker"><span>${esc(kicker)}</span>${key && GAMES[key].howto ? `<button class="help" aria-label="How to play">?</button>` : ""}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</header>`);
  const hb = $(".help", el);
  if (hb) hb.onclick = () => showTutorial(key);
  return el;
}
function finalBanner(won, score, outOf, title, text, profileId) {
  const el = h(`<div class="final ${won ? "win" : "loss"}"><div class="score">${score}${outOf ? `<small>/${outOf}</small>` : ""}</div><div><b>${esc(title)}</b><span>${esc(text)}</span>${profileId ? `<button class="linkbtn" data-prof="${profileId}">View player profile</button>` : ""}</div></div>`);
  return el;
}
function button(label, icon, cls, fn) {
  const b = h(`<button class="btn ${cls}">${icon || ""}<span>${esc(label)}</span></button>`);
  b.onclick = fn;
  return b;
}
function footer() {
  const el = h(`<div class="foot"><img class="foot-logo" src="icons/wordmark.png" alt="${APP_NAME}" width="160" height="66" loading="lazy"><p class="motto foot-motto">Know the game. <span>Own the Legacy.</span></p><p style="margin:0 0 8px"><button data-feedback>Report a problem or suggest something</button></p><div class="foot-support"></div><nav class="foot-links" aria-label="About"><a href="#/about">About</a><a href="#/privacy">Privacy</a><a href="#/terms">Terms</a>${window.AndroidBridge || onApple() ? "" : `<a href="${APK_URL}" rel="noopener">Android app</a>`}</nav><p style="margin:0">Player stats and transfers: Transfermarkt data via <a href="https://github.com/salimt/football-datasets" target="_blank" rel="noopener">football-datasets</a> and <a href="https://github.com/dcaribou/transfermarkt-datasets" target="_blank" rel="noopener">transfermarkt-datasets</a> (seasons to ${lastSeason()}, transfers to summer 2025).<br>Line-ups: <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a> and checked match reports.<br>Fan-made game. Not affiliated with any club, league or federation. No ads and no tracking cookies.</p></div>`);
  $("[data-feedback]", el).onclick = () => openFeedback();
  const sb = supportButton();
  if (sb) $(".foot-support", el).append(sb);
  return el;
}
function openFeedback() {
  const { el, close } = sheet(`<div class="head"><div><h2>Report a problem</h2><p>A wrong answer, a bug, or an idea. It goes straight to the team.</p></div><button class="close" aria-label="Close">${I.close}</button></div>
    <form class="fb" style="margin-top:14px"><label class="field"><span>What happened?</span><textarea maxlength="1000" required placeholder="e.g. Top 10 says X scored 20 goals but it was 22"></textarea></label>
    <button class="btn primary" type="submit"><span>Send</span></button></form>`);
  $("form", el).onsubmit = async (e) => {
    e.preventDefault();
    const msg = $("textarea", el).value.trim();
    if (!msg) return;
    const ok = window.ONLINE ? await window.ONLINE.feedback(msg, location.hash || "#/") : false;
    close();
    toast(ok ? "Thanks, your message was sent" : "Couldn't send. Check your connection.", ok ? "good" : "bad");
  };
}
function sheet(html, onClose) {
  const modal = $("#modal");
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  modal.hidden = false;
  const close = () => { modal.hidden = true; modal.innerHTML = ""; modal.onclick = null; if (onClose) onClose(); };
  modal.onclick = (e) => { if (e.target === modal || e.target.closest(".close")) close(); };
  return { el: $(".sheet", modal), close };
}
/** An in-game yes/no question (the browser's own confirm box doesn't appear inside the Android app). */
function ask(question, yes = "Yes", no = "Cancel") {
  return new Promise((resolve) => {
    let answered = false;
    const { el, close } = sheet(`<div class="head"><div><h2>${esc(question)}</h2></div><button class="close" aria-label="Close">${I.close}</button></div>
      <div class="actions ask-actions"><button class="btn quiet" data-no><span>${esc(no)}</span></button><button class="btn primary" data-yes><span>${esc(yes)}</span></button></div>`,
    () => { if (!answered) { answered = true; resolve(false); } });
    $("[data-yes]", el).onclick = () => { answered = true; close(); resolve(true); };
    $("[data-no]", el).onclick = () => close();
    setTimeout(() => $("[data-yes]", el).focus(), 30);
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-prof]");
  if (b) { e.preventDefault(); openProfile(+b.dataset.prof); }
});

/* ---------- player profile ---------- */
function openProfile(id) {
  const p = S.byId.get(id);
  if (!p) return;
  const posName = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" }[p.pos];
  const now = new Date().getFullYear();
  const path = p.car
    ? p.car.map((c, i) => {
      const next = p.car[i + 1];
      const to = next ? next[1] : null;
      return `<li><span class="yrs">${c[1] ?? ""}${to && to !== c[1] ? "–" + to : !next ? "–" : ""}</span><span>${esc(c[0])}${c[2] ? ' <em>(loan)</em>' : ""}</span></li>`;
    }).join("")
    : p.cl.map((c) => `<li><span class="yrs">${c[1]}–${c[2] + 1}</span><span>${esc(clubName(c[0]))}</span></li>`).join("");
  sheet(`<div class="head prof"><div class="avatar">${esc(p.n.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</div>
      <div><h2>${esc(p.n)}</h2><p>${flagOf(p.nat)} ${esc(countryName(p.nat))}, ${esc(posName)}${p.p2 ? ` (${esc(p.p2)})` : ""}${p.by ? `, born ${p.by}` : ""}</p></div>
      <button class="close" aria-label="Close">${I.close}</button></div>
    ${p.id > 0 ? `<div class="statgrid prof-stats"><div><b>${p.a5 ?? 0}</b><span>Big-five league games</span></div><div><b>${p.g5 ?? 0}</b><span>Big-five league goals</span></div><div><b>${p.by ? now - p.by : "–"}</b><span>Age now</span></div><div><b>${(p.car || p.cl).length}</b><span>Clubs</span></div></div>` : ""}
    ${path ? `<div class="label">Career</div><ol class="career">${path}</ol>` : `<p class="note">No club history in our data for this player.</p>`}
    <p class="note">Big-five leagues: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, from 1995/96 to ${lastSeason()}.</p>`);
}

/* ---------- badges ---------- */
const BADGES = [
  ["first_win", "First win", "Win any daily puzzle"],
  ["perfect10", "Perfect ten", "Name all ten in Top 10"],
  ["full_xi", "Full XI", "Name all eleven in a Line-Up"],
  ["hot_shot", "Hot shot", "Find the Hot & Cold player in 5 guesses or fewer"],
  ["first_touch", "First touch", "Solve a Career Path on the first club"],
  ["grid_master", "Grid master", "Fill all nine squares of a Grid"],
  ["sherlock", "Sherlock", "Solve Who Am I with 3 clues or fewer"],
  ["hl10", "On a run", "Reach 10 in Higher or Lower"],
  ["hl25", "Unstoppable", "Reach 25 in Higher or Lower"],
  ["streak3", "Hat-trick", "Win the same daily game 3 days in a row"],
  ["streak7", "Week of wins", "Win the same daily game 7 days in a row"],
  ["streak30", "Season ticket", "Win the same daily game 30 days in a row"],
  ["full_card", "Full card", "Finish every daily puzzle on one matchday"],
  ["challenger", "Challenger", "Send a challenge to a friend"],
  ["h2h_win", "Derby winner", "Win a head-to-head"],
  ["weekly_win", "Weekly hero", "Win a weekly challenge"],
  ["speedster", "Speedster", "Name 8 or more in Speed Top 10"],
  ["kit_master", "Kit master", "Get all 10 right in Kit Quiz"],
  ["trail_blazer", "Follow the money", "Solve a Transfer Trail with only the fees showing"],
  ["league_founder", "Chairman", "Start a friends league"],
  ["monthly_champ", "Player of the month", "Finish a month top of the leaderboard"],
  ["legend_hunter", "Club historian", "Name all ten in Club Legends"],
  ["sharp_eye", "Sharp eye", "Name the missing player at the first try"],
  ["historian", "Time keeper", "Get a Timeline right at the first try"],
  ["league_winner", "League champion", "Finish top of a friends league for a week"],
  ["loyal", "Regular", "Open the game 14 days in a row"],
];
function award(id) {
  if (store.data.badges[id]) return;
  store.data.badges[id] = dayNumber();
  store.save();
  const b = BADGES.find((x) => x[0] === id);
  if (b) setTimeout(() => toast(`Badge unlocked: ${b[1]}`, "good", 2600), 900);
}

/* ---------- finishing a daily puzzle ---------- */
const DAILY_GAMES = ["top10", "legends", "lineup", "missing", "hotcold", "career", "grid", "whoami", "transfer", "timeline", "kits"];
/** Records a finished daily puzzle: stats, streak badges, online leaderboard. */
function finishDaily(game, day, won, pts, detail) {
  const st = store.record(game, day, won);
  const hist = (store.data.hist = store.data.hist || {});
  const hg = (hist[game] = hist[game] || []);
  if (!hg.some((x) => x[0] === day)) { hg.push([day, pts, won ? 1 : 0]); if (hg.length > 400) hg.shift(); store.save(); }
  addCoins(Math.round(pts / 10) + (won ? 5 : 0), won ? "puzzle won" : "puzzle played");
  const state = store.daily(game, day);
  if (state) { state.pts = pts; store.setDaily(game, day, state); }
  if (won) award("first_win");
  if (st.streak >= 3) award("streak3");
  if (st.streak >= 7) award("streak7");
  if (st.streak >= 30) award("streak30");
  if (DAILY_GAMES.every((g) => (store.daily(g, day) || {}).done)) award("full_card");
  if (window.ONLINE) { window.ONLINE.submit(game, day, pts, won, detail); window.ONLINE.track("finish", game); }
}
/** Sends running progress to a live head-to-head room (practice puzzles opened from a room link). */
function liveProgress(game, pts) {
  const c = PR[game] && PR[game].challenge;
  if (c && c.room && window.ONLINE) window.ONLINE.live(c.room, pts);
}
/** Records a finished weekly challenge. */
function finishWeekly(won, pts) {
  const week = weekNumber();
  store.record("weekly", week, won);
  addCoins(won ? 30 : Math.round(pts / 10), won ? "weekly challenge won" : "weekly challenge played");
  if (won) award("weekly_win");
  if (window.ONLINE) { window.ONLINE.submit("weekly", (week - 1) * 7 + 1, pts, won); window.ONLINE.track("finish", "weekly"); }
}
/** Practice results only count for head-to-head rooms. */
function finishPractice(game, pts) {
  if (window.ONLINE) window.ONLINE.track("finish", game);
  const c = PR[game] && PR[game].challenge;
  if (c && c.room && window.ONLINE) window.ONLINE.roomResult(c.room, pts);
}

/* ---------- animated result card (image) ---------- */
const CARD_COLORS = { g: "#5ac521", y: "#f2c230", r: "#e5384a", x: "#3a463e", s: "#f2c230" };
let wordmarkImg = null;
function loadWordmark() {
  if (wordmarkImg) return Promise.resolve(wordmarkImg);
  return new Promise((res) => { const im = new Image(); im.onload = () => { wordmarkImg = im; res(im); }; im.onerror = () => res(null); im.src = "icons/wordmark.png"; });
}
/**
 * Shows the result as a branded image card that animates in, ready to share as a picture.
 * opts: { game, mode, title, score, sub, squares: ["g"|"y"|"r"|"x"|hex...], cols, text }
 */
async function showCard(opts) {
  const g = GAMES[opts.game];
  const W = 1080, H = 1350;
  const { el } = sheet(`<div class="head"><div><h2>Your result card</h2><p>Share it as a picture.</p></div><button class="close" aria-label="Close">${I.close}</button></div>
    <div class="cardwrap"><canvas width="${W}" height="${H}"></canvas></div><div class="actions" style="justify-content:center"></div>`);
  const cv = $("canvas", el);
  const ctx = cv.getContext("2d");
  const accent = getComputedStyle(document.documentElement).getPropertyValue(g.color.replace(/var\((.*)\)/, "$1")).trim() || "#5ac521";
  try { await document.fonts.load("800 100px Archivo"); } catch (e) { /* fallback */ }
  const logo = await loadWordmark();
  const wide = (px, weight = 800) => { ctx.font = `${weight} ${px}px Archivo, sans-serif`; if ("fontStretch" in ctx) ctx.fontStretch = "expanded"; };
  const normal = (px, weight = 500) => { ctx.font = `${weight} ${px}px Archivo, sans-serif`; if ("fontStretch" in ctx) ctx.fontStretch = "normal"; };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  const dur = reduce ? 1 : 1400;
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  function draw(t) {
    const k = Math.min(1, (t - t0) / dur);
    ctx.fillStyle = "#050705";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, 0, 50, W / 2, 0, 900);
    glow.addColorStop(0, "rgba(90,197,33,.30)"); glow.addColorStop(1, "rgba(90,197,33,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(90,197,33,.25)"; ctx.lineWidth = 3; ctx.strokeRect(36, 36, W - 72, H - 72);
    if (logo) { const lw = 520, lh = lw * logo.height / logo.width; ctx.drawImage(logo, (W - lw) / 2, 74, lw, lh); }
    wide(30, 700); ctx.textAlign = "center";
    const m1 = "Know the game. ", m2 = "Own the Legacy.";
    const w1 = ctx.measureText(m1).width, w2 = ctx.measureText(m2).width;
    ctx.textAlign = "left";
    ctx.fillStyle = "#f3f6f3"; ctx.fillText(m1, (W - w1 - w2) / 2, 272);
    ctx.fillStyle = "#8fe33a"; ctx.fillText(m2, (W - w1 - w2) / 2 + w1, 272);
    ctx.fillStyle = accent; ctx.fillRect(90, 330, 8, 64);
    ctx.fillStyle = "#f3f6f3"; wide(54); ctx.fillText(g.title, 118, 382);
    ctx.fillStyle = "rgba(243,246,243,.6)"; normal(34);
    ctx.fillText(opts.mode === "daily" ? `Matchday ${dayNumber()}` : opts.mode === "weekly" ? `Week ${weekNumber()}` : opts.mode === "endless" ? "Endless" : "Practice", 118, 436);
    const sc = String(opts.score);
    const m = sc.match(/^(\d+)(.*)$/);
    const shown = m ? Math.round(+m[1] * ease(Math.min(1, k * 1.4))) + m[2] : sc;
    const grad = ctx.createLinearGradient(0, 470, 0, 700);
    grad.addColorStop(0, "#8fe33a"); grad.addColorStop(1, "#2f9e16");
    ctx.fillStyle = grad; wide(250, 900); ctx.fillText(shown, 84, 700);
    ctx.fillStyle = "#e8efe9"; normal(42, 600);
    const words = String(opts.title || "").split(" ");
    let line = "", y = 790;
    for (const w of words) {
      if (ctx.measureText(line + w).width > W - 180) { ctx.fillText(line, 90, y); line = ""; y += 56; if (y > 900) break; }
      line += w + " ";
    }
    if (y <= 900) ctx.fillText(line, 90, y);
    const sq = opts.squares || [];
    const cols = opts.cols || Math.min(sq.length, 11);
    const size = Math.min(76, Math.floor((W - 180 - (cols - 1) * 14) / cols));
    sq.forEach((c, i) => {
      const local = Math.max(0, Math.min(1, (k * (sq.length + 6) - i) / 6));
      if (local <= 0) return;
      const s = size * ease(local);
      const col = i % cols, row = Math.floor(i / cols);
      const x = 90 + col * (size + 14) + (size - s) / 2;
      const yy = 960 + row * (size + 14) + (size - s) / 2;
      ctx.fillStyle = CARD_COLORS[c] || c;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, yy, s, s, 14) : ctx.rect(x, yy, s, s); ctx.fill();
    });
    if (opts.sub) { ctx.fillStyle = "rgba(243,246,243,.72)"; normal(34); ctx.fillText(opts.sub, 90, 1200); }
    ctx.fillStyle = "#8fe33a"; normal(32, 700); ctx.fillText("sooforce.github.io/football-games", 90, 1262);
    if (k < 1) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  const acts = $(".actions", el);
  acts.append(button("Share image", I.image, "primary", () => shareCanvas(cv, `${g.title} result`)));
  acts.append(button("Share as text", I.share, "", () => share(opts.text)));
}
function shareCanvas(cv, title) {
  const dataUrl = cv.toDataURL("image/png");
  try { if (window.AndroidBridge && window.AndroidBridge.shareImage) return window.AndroidBridge.shareImage(dataUrl.split(",")[1], title); } catch (e) { /* fall through */ }
  cv.toBlob((blob) => {
    const file = new File([blob], "football-legacy.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title }).catch(() => {});
    else { const a = document.createElement("a"); a.href = dataUrl; a.download = "football-legacy.png"; a.click(); toast("Image saved"); }
  });
}
function resultActions(game, mode, card, practiceKey) {
  const act = h(`<div class="actions"></div>`);
  act.append(button("Share result", I.share, "primary", () => showCard({ ...card, game, mode })));
  if (mode === "practice" && practiceKey != null) act.append(challengeButton(game, practiceKey, card.scoreText || String(card.score)));
  else { const sb = supportButton(); if (sb) act.append(sb); }
  return act;
}

/* ================= SUPPORT (voluntary donations) ================= */
function openSupport() {
  const url = (window.FB_CONFIG || {}).supportUrl;
  if (!url) return;
  if (window.AndroidBridge && window.AndroidBridge.openUrl) window.AndroidBridge.openUrl(url);
  else window.open(url, "_blank", "noopener");
}
/** "Support Football Legacy": a quiet link, never in the way of a puzzle. */
function supportButton(cls = "quiet") {
  if (!(window.FB_CONFIG || {}).supportUrl) return null;
  const b = button("Support Football Legacy", I.heart, `${cls} support`, () => sheet(`<div class="head"><div><h2>Support Football Legacy</h2><p>Free to play, always</p></div><button class="close" aria-label="Close">${I.close}</button></div>
    <p class="note" style="font-size:15px">Football Legacy is made by one football fan in Cyprus, with no ads. If you enjoy it, a small donation helps pay for running it and building new games. It's completely optional, and every daily puzzle stays free.</p>
    <div class="actions" style="justify-content:center"><button class="btn primary" data-go>${I.heart}<span>Donate with PayPal</span></button></div>
    <p class="note" style="text-align:center">You'll leave the game to pay on PayPal's site. Donations don't buy coins or other in-game benefits.</p>`));
  b.addEventListener("click", () => setTimeout(() => { const go = $("#modal [data-go]"); if (go) go.onclick = () => { $("#modal").hidden = true; $("#modal").innerHTML = ""; openSupport(); }; }, 0));
  return b;
}

/* ================= HOME ================= */
function fixture(id, day) {
  const g = GAMES[id];
  return `<a class="fixture" href="#/${id}" style="--game:${g.color}"><span class="ico">${g.icon}</span>
    <span><h2>${esc(g.title)}</h2><p>${esc(g.desc)}</p></span>${g.status ? g.status(day) : ""}</a>`;
}
function renderHome() {
  const day = dayNumber();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const theme = currentTheme();
  app.innerHTML = "";
  app.append(h(`<p class="motto hero-motto">Know the game. <span>Own the Legacy.</span></p>`));
  const head = h(`<section class="matchday" aria-label="Matchday ${day}"><div class="num">${day}</div>
    <div><div class="word">Matchday</div><div class="date">${today}</div><div class="next">New puzzles in <span>${countdownText()}</span></div></div></section>`);
  app.append(head);
  startCountdown($(".next span", head));
  const done = DAILY_GAMES.filter((g) => (store.daily(g, day) || {}).done).length;
  app.append(h(`<div class="progress"><div class="bar"><i style="width:${(done / DAILY_GAMES.length) * 100}%"></i></div><span>${done} of ${DAILY_GAMES.length} done today</span></div>`));
  app.append(h(`<div class="theme">${I.calendar}<div><b>${esc(theme.name)}</b><span>${esc(theme.desc)}</span></div></div>`));
  app.append(h(`<h3 class="section">Today's puzzles</h3>`));
  app.append(h(`<nav class="fixtures">${DAILY_GAMES.map((id) => fixture(id, day)).join("")}</nav>`));
  app.append(h(`<h3 class="section">Weekly challenge</h3>`));
  app.append(h(`<nav class="fixtures">${fixture("weekly", day)}</nav>`));
  app.append(h(`<h3 class="section">Endless</h3>`));
  app.append(h(`<nav class="fixtures">${fixture("higherlower", day)}${fixture("speed", day)}</nav>`));
  app.append(h(`<h3 class="section">Play with others</h3>`));
  app.append(h(`<nav class="fixtures">${fixture("spectrum", day)}</nav>`));
  app.append(h(`<nav class="tiles">
    <a class="tile-link" href="#/leaderboard">${I.trophy}<b>Leaderboard</b><span>Today and this week</span></a>
    <a class="tile-link" href="#/leagues">${I.users}<b>Friends leagues</b><span>Your own table</span></a>
    <a class="tile-link" href="#/h2h">${I.swords}<b>Head-to-head</b><span>Same puzzle, live</span></a>
    <a class="tile-link" href="#/halloffame">${I.star}<b>Hall of fame</b><span>Monthly champions</span></a>
    <a class="tile-link" href="#/badges">${I.badge}<b>Badges</b><span>${Object.keys(store.data.badges).length} of ${BADGES.length}</span></a>
    <a class="tile-link" href="#/profile">${I.user}<b>Profile</b><span>${esc(playerNick())}</span></a>
  </nav>`));
  const card = appCard();
  if (card) { app.append(h(`<h3 class="section">Play on your phone</h3>`)); app.append(card); }
  app.append(footer());
}
function statusPill(game, day, fmt) {
  const st = store.daily(game, day);
  if (!st) return `<span class="res play">Play</span>`;
  if (!st.done) return `<span class="res part">Resume</span>`;
  return `<span class="res ${st.won ? "won" : "lost"}">${fmt(st)}</span>`;
}
function countdownText() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((next - now) / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
let tickTimer = null;
function startCountdown(el) {
  clearInterval(tickTimer);
  const day = dayNumber();
  tickTimer = setInterval(() => {
    if (!document.body.contains(el)) return clearInterval(tickTimer);
    if (dayNumber() !== day) { route(); return; }
    el.textContent = countdownText();
  }, 1000);
}

/* ================= ANDROID APP DOWNLOAD (website only) ================= */
const APK_URL = "https://github.com/sooforce/football-games/releases/latest/download/FootballLegacy.apk";
const onAndroidPhone = () => /Android/i.test(navigator.userAgent);
const onApple = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/* Installing: Android phones get the app file; iPhones and computers can add the website itself
   (a "web app" that opens in its own window, works offline and keeps your progress). */
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  const old = $(".appcard");
  if (old) { const n = appCard(); if (n) old.replaceWith(n); }
});
window.addEventListener("appinstalled", () => { installPrompt = null; toast("Football Legacy is installed", "good"); const c = $(".appcard"); if (c) c.remove(); });
const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
function appCard() {
  if (window.AndroidBridge || standalone()) return null;
  if (onApple()) {
    const el = h(`<section class="appcard"><div class="appcard-ico">${I.download}</div><div class="appcard-text"><b>Add it to your Home Screen</b>
      <span>Open Football Legacy like an app, full screen, straight from your iPhone's Home Screen.</span></div>
      <button class="btn primary"><span>Show me how</span></button></section>`);
    $("button", el).onclick = () => sheet(`<div class="head"><div><h2>Add to Home Screen</h2><p>In Safari, takes 10 seconds</p></div><button class="close" aria-label="Close">${I.close}</button></div>
      <ol class="whatsnew"><li>Tap the <b>Share</b> button (the square with an arrow) at the bottom of Safari.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Football Legacy now opens from its own icon.</li></ol>
      <p class="note">Sign in with your email inside it to keep the same nickname and progress as on your other devices.</p>`);
    return el;
  }
  const phone = onAndroidPhone();
  if (!phone && installPrompt) {
    const el = h(`<section class="appcard"><div class="appcard-ico">${I.download}</div><div class="appcard-text"><b>Install on this computer</b>
      <span>Opens in its own window from your desktop or taskbar, and works offline. Android phone? <a href="${APK_URL}" rel="noopener">Get the Android app</a>.</span></div>
      <button class="btn primary">${I.download}<span>Install</span></button></section>`);
    $("button", el).onclick = async () => {
      const ev = installPrompt;
      if (!ev) return;
      installPrompt = null;
      ev.prompt();
      try { await ev.userChoice; } catch (e) { /* ignore */ }
    };
    return el;
  }
  const el = h(`<section class="appcard"><div class="appcard-ico">${I.android}</div><div class="appcard-text"><b>Get the Android app</b>
    <span>${phone ? "Daily reminders, faster loading and one tap from your home screen. Free, about 3 MB." : "Open this page on your Android phone to install it, or download the file and send it to your phone."}</span></div>
    <a class="btn primary" href="${APK_URL}" rel="noopener" data-apk>${I.download}<span>Download</span></a></section>`);
  $("[data-apk]", el).onclick = () => {
    setTimeout(() => sheet(`<div class="head"><div><h2>Installing the app</h2><p>Takes about a minute</p></div><button class="close" aria-label="Close">${I.close}</button></div>
      <ol class="whatsnew">
        <li>Wait for <b>FootballLegacy.apk</b> to finish downloading, then open it from your notifications or Downloads.</li>
        <li>If your phone asks, allow your browser to install apps ("Install unknown apps"), then go back and tap <b>Install</b>.</li>
        <li>Open Football Legacy. Sign in with the same email to bring your nickname and progress with you.</li>
      </ol><p class="note">The app tells you when there's an update. It's built from this site's public code and signed by sooforce; Play Protect may still ask you to confirm, because it isn't on the Play Store yet.</p>`), 400);
  };
  return el;
}

/* ================= THEME ================= */
function applyTheme() {
  const pref = store.data.theme || "dark";
  const light = pref === "light" || (pref === "system" && window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme = light ? "light" : "dark";
  const m = $('meta[name="theme-color"]');
  if (m) m.content = "#050705"; // the top bar stays dark in both themes
  const cs = $('meta[name="color-scheme"]');
  if (cs) cs.content = light ? "light" : "dark";
}
if (window.matchMedia) matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => applyTheme());

/* ================= DAILY LOGIN COINS ================= */
function loginBonus() {
  const day = dayNumber();
  const L = (store.data.login = store.data.login || { last: 0, run: 0 });
  if (L.last === day) return;
  L.run = L.last === day - 1 ? L.run + 1 : 1;
  L.last = day;
  const coins = Math.min(5 + (L.run - 1), 15);
  store.save();
  setTimeout(() => {
    addCoins(coins);
    toast(L.run > 1 ? `+${coins} coins: day ${L.run} in a row` : `+${coins} coins for today's visit`, "good", 2600);
  }, 900);
  if (L.run >= 14) award("loyal");
}

/* ================= MY STATS ================= */
/** Every finished daily puzzle, from the saved results on this device (and your account, if signed in). */
function resultsByGame() {
  const out = {};
  const add = (g, d, pts, won) => {
    const a = (out[g] = out[g] || new Map());
    if (!a.has(d)) a.set(d, { d, pts, won });
  };
  for (const [g, rows] of Object.entries(store.data.hist || {})) for (const [d, pts, won] of rows) add(g, d, pts, !!won);
  for (const [k, st] of Object.entries(store.data.daily || {})) {
    const m = /^([a-z0-9]+):(\d+)$/.exec(k);
    if (m && st && st.done && st.pts != null && DAILY_GAMES.includes(m[1])) add(m[1], +m[2], st.pts, !!st.won);
  }
  return out;
}
function renderStats() {
  app.innerHTML = "";
  app.append(h(`<h1 class="page-title">My stats</h1>`));
  const today = dayNumber();
  const R = resultsByGame();
  const all = Object.values(R).flatMap((m) => [...m.values()]);
  if (!all.length) {
    app.append(h(`<div class="statblock"><h2>No results yet</h2><p class="note">Finish a daily puzzle and your scores, averages and trends will appear here.</p><div class="actions left"><a class="btn primary" href="#/"><span>Play today's puzzles</span></a></div></div>`));
    app.append(footer());
    return;
  }
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, x) => a + x.pts, 0) / xs.length) : 0);
  const last7 = all.filter((x) => x.d > today - 7), prev7 = all.filter((x) => x.d <= today - 7 && x.d > today - 14);
  const wins = all.filter((x) => x.won).length;
  const trend = (a, b) => (!b.length || !a.length ? "" : avg(a) > avg(b) ? `<i class="up">▲ ${avg(a) - avg(b)}</i>` : avg(a) < avg(b) ? `<i class="down">▼ ${avg(b) - avg(a)}</i>` : `<i>same</i>`);
  app.append(h(`<section class="statblock"><h2>Overall</h2><div class="statgrid">
    <div><b>${all.length}</b><span>Puzzles finished</span></div><div><b>${avg(all)}</b><span>Average score</span></div>
    <div><b>${Math.round((100 * wins) / all.length)}%</b><span>Won</span></div><div><b>${avg(last7)}</b><span>Average, last 7 days ${trend(last7, prev7)}</span></div></div></section>`));
  // Points per day, last 14 days: one series, bars from zero, value on tap.
  const days = [];
  for (let d = Math.max(1, today - 13); d <= today; d++) days.push({ d, v: all.filter((x) => x.d === d).reduce((a, x) => a + x.pts, 0) });
  const max = Math.max(1, ...days.map((x) => x.v));
  const chart = h(`<section class="statblock"><h2>Points per day</h2><p class="note" style="margin:-6px 0 10px">All daily puzzles added up, last 14 matchdays. Tap a bar for the number.</p>
    <div class="ubars" style="grid-template-columns:repeat(${days.length},1fr)" role="img" aria-label="Points per day, highest ${max}">
      ${days.map((x) => `<button class="ubar" style="--v:${x.v / max}" title="Matchday ${x.d}: ${x.v} points" aria-label="Matchday ${x.d}: ${x.v} points"><i></i></button>`).join("")}
    </div><div class="uaxis"><span>Matchday ${days[0].d}</span><span>${max} max</span><span>Today</span></div><div class="utip" aria-live="polite"></div></section>`);
  const tip = $(".utip", chart);
  chart.addEventListener("click", (e) => { const b = e.target.closest(".ubar"); if (b) tip.textContent = b.title; });
  chart.addEventListener("mouseover", (e) => { const b = e.target.closest(".ubar"); if (b) tip.textContent = b.title; });
  app.append(chart);
  const rows = DAILY_GAMES.filter((g) => R[g]).map((g) => {
    const xs = [...R[g].values()];
    const a7 = xs.filter((x) => x.d > today - 7), p7 = xs.filter((x) => x.d <= today - 7 && x.d > today - 14);
    return { g, n: xs.length, avg: avg(xs), best: Math.max(...xs.map((x) => x.pts)), win: Math.round((100 * xs.filter((x) => x.won).length) / xs.length), tr: trend(a7, p7) };
  }).sort((a, b) => b.avg - a.avg);
  app.append(h(`<section class="statblock"><h2>Game by game</h2><p class="note" style="margin:-6px 0 10px">Sorted by average score. Arrows compare the last 7 days with the 7 before.</p>
    <table class="utable"><thead><tr><th>Game</th><th>Played</th><th>Average</th><th>Best</th><th>Won</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><a href="#/${r.g}">${esc(GAMES[r.g].title)}</a></td><td>${r.n}</td><td>${r.avg} ${r.tr}</td><td>${r.best}</td><td>${r.win}%</td></tr>`).join("")}
    </tbody></table></section>`));
  if (rows.length) {
    const best = rows[0], worst = rows[rows.length - 1];
    app.append(h(`<p class="note">Your strongest game is <b>${esc(GAMES[best.g].title)}</b> (average ${best.avg}).${rows.length > 1 ? ` The most room to grow: <b>${esc(GAMES[worst.g].title)}</b> (average ${worst.avg}).` : ""}</p>`));
  }
  app.append(footer());
}

/* ================= PROFILE (stats, settings) ================= */
function renderProfile() {
  app.innerHTML = "";
  const nick = playerNick();
  const today = dayNumber();
  const stats = DAILY_GAMES.map((g) => [g, store.stat(g)]);
  const played = stats.reduce((a, [, s]) => a + s.played, 0);
  const wins = stats.reduce((a, [, s]) => a + s.wins, 0);
  const fav = stats.slice().sort((a, b) => b[1].played - a[1].played)[0];
  const bestStreak = Math.max(0, ...stats.map(([, s]) => s.best));
  const initials = (nick || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  app.append(h(`<section class="profile-hero"><div class="avatar">${esc(initials)}</div><div><h1>${esc(nick || "Guest player")}</h1>
    <p>${plural(Object.keys(store.data.badges).length, "badge")}, ${store.data.coins} coins${fav && fav[1].played ? `, favourite: ${esc(GAMES[fav[0]].title)}` : ""}</p></div></section>`));
  app.append(h(`<section class="statblock"><h2>Career totals</h2><div class="statgrid">
    <div><b>${played}</b><span>Daily played</span></div><div><b>${wins}</b><span>Wins</span></div>
    <div><b>${bestStreak}</b><span>Best streak</span></div><div><b>${store.data.best.hl || 0}</b><span>Best H/L run</span></div></div></section>`));
  if (ACCOUNT.enabled) app.append(ACCOUNT.block());
  app.append(settingsBlock());
  app.append(h(`<div class="actions"><a class="btn primary" href="#/mystats">${I.stats}<span>My stats</span></a><a class="btn" href="#/badges">${I.badge}<span>Badges</span></a><a class="btn" href="#/leagues">${I.users}<span>Leagues</span></a><a class="btn" href="#/halloffame">${I.star}<span>Hall of fame</span></a></div>`));
  app.append(h(`<h3 class="section">Game by game</h3>`));
  for (const [g, st] of stats) {
    const pct = st.played ? Math.round((100 * st.wins) / st.played) : 0;
    const streak = st.lastWin === today || st.lastWin === today - 1 ? st.streak : 0;
    app.append(h(`<section class="statblock" style="--game:${GAMES[g].color}"><h2><i></i>${esc(GAMES[g].title)}</h2><div class="statgrid">
      <div><b>${st.played}</b><span>Played</span></div><div><b>${pct}%</b><span>Won</span></div><div><b>${streak}</b><span>Streak</span></div><div><b>${st.best}</b><span>Best</span></div></div></section>`));
  }
  const sp = store.data.best.speed || 0, wk = store.stat("weekly");
  app.append(h(`<section class="statblock" style="--game:var(--g-speed)"><h2><i></i>Endless and weekly</h2><div class="statgrid">
    <div><b>${store.data.best.hl || 0}</b><span>Higher/Lower best</span></div><div><b>${sp}</b><span>Speed best</span></div><div><b>${wk.played}</b><span>Weeklies played</span></div><div><b>${wk.wins}</b><span>Weeklies won</span></div></div></section>`));
  app.append(footer());
}
function settingsBlock() {
  const el = h(`<section class="statblock settings"><h2>Settings</h2>
    <div class="themepick" role="radiogroup" aria-label="Theme"><span>Theme</span><div class="seg">${[["dark", "Dark"], ["light", "Light"], ["system", "Auto"]].map(([k, l]) => `<button data-theme="${k}" role="radio" aria-checked="${(store.data.theme || "dark") === k}" class="${(store.data.theme || "dark") === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="rivals" hidden><label class="toggle"><input type="checkbox"><span>Friend notifications (challenges, answers, and when a friend beats you)</span></label></div>
    <div class="reminder" hidden><label class="toggle"><input type="checkbox"><span>Daily reminder</span></label><input type="time" value="${esc(store.data.remindAt || "09:00")}"></div>
    <button class="btn quiet danger" data-reset>Reset all progress on this device</button></section>`);
  el.querySelectorAll("[data-theme]").forEach((b) => (b.onclick = () => {
    store.data.theme = b.dataset.theme;
    store.save();
    applyTheme();
    el.querySelectorAll("[data-theme]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
  }));
  if (window.AndroidBridge && window.AndroidBridge.setRivals) {
    const rb = $(".rivals", el);
    rb.hidden = false;
    const cb = $("input", rb);
    cb.checked = store.data.rivals !== false;
    cb.onchange = () => { store.data.rivals = cb.checked; store.save(); if (window.ONLINE) window.ONLINE.syncRivals(); toast(cb.checked ? "Friend notifications are on" : "Friend notifications are off"); };
  }
  if (window.AndroidBridge && window.AndroidBridge.setReminder) {
    const box = $(".reminder", el);
    box.hidden = false;
    const cb = $("input[type=checkbox]", box), tm = $("input[type=time]", box);
    cb.checked = !!store.data.remind;
    const apply = () => {
      store.data.remind = cb.checked;
      store.data.remindAt = tm.value || "09:00";
      store.save();
      const [hh, mm] = store.data.remindAt.split(":").map(Number);
      window.AndroidBridge.setReminder(cb.checked, hh, mm);
      toast(cb.checked ? `Reminder set for ${store.data.remindAt} every day` : "Reminder off");
    };
    cb.addEventListener("change", apply);
    tm.addEventListener("change", () => { if (cb.checked) apply(); });
  }
  $("[data-reset]", el).onclick = async () => {
    if (!(await ask("Delete all your stats, streaks, coins and badges on this device?", "Delete"))) return;
    const { nick: n, device, leagues } = store.data;
    store.data = { nick: n, device, leagues };
    store.save();
    store.load();
    updateCoins();
    toast("Progress reset");
    route();
  };
  return el;
}
function renderBadges() {
  app.innerHTML = "";
  const got = store.data.badges;
  app.append(h(`<h1 class="page-title">Badges</h1>`));
  app.append(h(`<p class="note">${Object.keys(got).length} of ${BADGES.length} unlocked.</p>`));
  const grid = h(`<div class="badges"></div>`);
  for (const [id, name, desc] of BADGES) {
    grid.append(h(`<div class="badge ${got[id] ? "on" : ""}"><span class="medal">${I.badge}</span><b>${esc(name)}</b><span>${esc(desc)}</span>${got[id] ? `<small>Matchday ${got[id]}</small>` : ""}</div>`));
  }
  app.append(grid);
  app.append(footer());
}

/* ================= ROUTER ================= */
const ONLINE_PAGES = ["leaderboard", "h2h", "leagues", "halloffame"];
const INFO_PAGES = { mystats: () => renderStats(), about: () => renderAbout(), privacy: () => renderPrivacy(), terms: () => renderTerms(), admin: (parts) => openAdmin(parts[1]) };
const calmMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function route() {
  if (document.startViewTransition && !calmMotion() && route._ready) {
    const t = document.startViewTransition(() => routeNow());
    for (const pr of [t.ready, t.finished, t.updateCallbackDone]) if (pr) pr.catch(() => {});
  } else {
    routeNow();
    if (!calmMotion()) { app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter"); }
  }
  route._ready = true;
}
function routeNow() {
  if (/(^#\/?|&)(access_token|error)=/.test(location.hash)) { ACCOUNT.fromLink().then(() => routeNow()); return; }
  clearInterval(tickTimer);
  if (window.ONLINE) window.ONLINE.stopTimers();
  if (window._gameTimer) { clearInterval(window._gameTimer); window._gameTimer = null; }
  $("#toast").hidden = true;
  const modal = $("#modal");
  modal.hidden = true;
  modal.innerHTML = "";
  if (window._modalKey) { document.removeEventListener("keydown", window._modalKey); window._modalKey = null; }
  const parts = location.hash.replace(/^#\/?/, "").split("?")[0].split("/");
  const page = parts[0] || "";
  const mode = parts[1] === "practice" ? "practice" : "daily";
  $("#backBtn").hidden = page === "";
  window.scrollTo(0, 0);
  updateCoins();
  if (GAMES[page]) {
    GAMES[page].render(mode, parts);
    if (window.ONLINE) window.ONLINE.track("start", page);
    if (!store.data.seen[page] && GAMES[page].howto) setTimeout(() => showTutorial(page), 250);
  } else if (page === "stats" || page === "profile") renderProfile();
  else if (page === "badges") renderBadges();
  else if (INFO_PAGES[page]) INFO_PAGES[page](parts);
  else if (ONLINE_PAGES.includes(page) && window.ONLINE) window.ONLINE.render(page, parts);
  else renderHome();
  const robots = $('meta[name="robots"]');
  if (robots) robots.content = page === "admin" ? "noindex, nofollow" : "index, follow";
  if (page === "") INBOX.draw();
  const h1 = $("h1", app);
  document.title = page && h1 ? `${h1.textContent} | ${APP_NAME}` : `${APP_NAME}: Know the game. Own the Legacy.`;
}

/* ---------- connection, updates ---------- */
function watchConnection() {
  const bar = $("#offline");
  const set = () => { bar.hidden = navigator.onLine; document.body.classList.toggle("is-offline", !navigator.onLine); };
  window.addEventListener("online", () => { set(); toast("Back online", "good"); if (window.ONLINE) window.ONLINE.flush(); if (ACCOUNT.user()) ACCOUNT.push(); });
  window.addEventListener("offline", set);
  set();
}
function updatePrompt(text, label, fn) {
  const bar = $("#updatebar");
  bar.innerHTML = `<span>${esc(text)}</span><button class="btn primary small"><span>${esc(label)}</span></button><button class="close" aria-label="Later">${I.close}</button>`;
  bar.hidden = false;
  $(".btn", bar).onclick = fn;
  $(".close", bar).onclick = () => (bar.hidden = true);
}
/** Android: compare the installed build with the newest GitHub release and offer a one-tap download. */
async function checkAppUpdate() {
  const B = window.AndroidBridge;
  if (!B || !B.versionCode) return;
  try {
    const mine = Number(B.versionCode());
    const r = await fetch("https://api.github.com/repos/sooforce/football-games/releases/latest", { headers: { Accept: "application/vnd.github+json" } });
    if (!r.ok) return;
    const rel = await r.json();
    const latest = Number(String(rel.tag_name || "").replace(/\D/g, ""));
    const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
    if (!apk || !(latest > mine) || store.data.skipBuild === latest) return;
    updatePrompt("A new version of Football Legacy is available.", "Update", () => {
      B.openUrl(apk.browser_download_url);
      toast("Downloading. Open the file when it finishes to install.", "", 4000);
      $("#updatebar").hidden = true;
    });
    $("#updatebar .close").onclick = () => { $("#updatebar").hidden = true; store.data.skipBuild = latest; store.save(); };
  } catch (e) { /* offline */ }
}
/** Website: when a new version has been downloaded in the background, offer a reload. */
function registerWorker() {
  if (!("serviceWorker" in navigator) || location.protocol !== "https:" || window.AndroidBridge) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then((reg) => {
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) updatePrompt("A new version of Football Legacy is ready.", "Reload", () => location.reload());
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  $("#backBtn").innerHTML = I.back;
  $("#statsBtn").innerHTML = I.user;
  $("#backBtn").onclick = () => (location.hash = "#/");
  window.addEventListener("hashchange", route);
  store.load();
  applyTheme();
  await ACCOUNT.fromLink();
  updateCoins();
  watchConnection();
  try {
    await loadData();
    route();
    if (window.ONLINE) window.ONLINE.trackVisit();
    showWhatsNew();
    loginBonus();
    INBOX.check();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) INBOX.check(); });
    if (window.ONLINE && window.ONLINE.syncRivals) window.ONLINE.syncRivals();
    if (window.ONLINE && window.ONLINE.checkLeagueWins) window.ONLINE.checkLeagueWins();
    if (ACCOUNT.user()) ACCOUNT.settle();
    if (ACCOUNT.user()) ACCOUNT.pull().then((ok) => { if (ok && (location.hash === "" || location.hash === "#/") && $("#modal").hidden) routeNow(); });
    checkAppUpdate();
  } catch (e) {
    app.innerHTML = `<div class="loading">The game data didn't load. Check your connection and reopen the app.</div>`;
    console.error(e);
  }
  registerWorker();
});
