/* Football Brain core: helpers, storage, data, shared UI, profiles, badges, result cards, home and router.
   Plain JavaScript, no build step. Games register themselves in GAMES (games.js). */
"use strict";

const SITE_URL = "https://sooforce.github.io/football-games/";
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
  const [pl, t10, lu, hc, gr] = await Promise.all(["players.json", "top10.json", "lineups.json", "hotcold.json", "grids.json"].map(get));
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
  S.secrets = hc.secrets.filter((id) => S.byId.has(id));
  S.grids = gr;
}
function puzzleIndex(order, day) {
  const n = order.length;
  return order[(((day - 1) % n) + n) % n];
}
const clubName = (id) => S.clubs[id] || "Unknown club";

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
function dailySecret(game, salt) {
  const order = shuffleSeeded(secretPool(2), salt);
  return order[(dayNumber() - 1 + order.length * 100) % order.length];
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
    const name = store.data.nick || "A friend";
    const url = `${SITE_URL}#/${game}/practice?p=${encodeURIComponent(key)}&s=${encodeURIComponent(scoreText)}&n=${encodeURIComponent(name)}`;
    share(`I scored ${scoreText} on this ${GAMES[game].title} puzzle in Football Brain. Can you beat me?\n${url}`);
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
  }
}
function question(game, color, title, sub, mode) {
  const kicker = mode === "daily" ? `${game}, matchday ${dayNumber()}` : `${game}, practice`;
  return h(`<header class="question" style="--game:${color}"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</header>`);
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
  return h(`<p class="foot">Player stats and transfers: Transfermarkt data via <a href="https://github.com/salimt/football-datasets" target="_blank" rel="noopener">football-datasets</a> (seasons to 2024/25, transfers to summer 2025).<br>Line-ups: <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a> and checked match reports.<br>Fan-made game. Not affiliated with any club, league or federation. The game counts visits and plays anonymously; no personal data is stored.</p>`);
}
function sheet(html, onClose) {
  const modal = $("#modal");
  modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  modal.hidden = false;
  const close = () => { modal.hidden = true; modal.innerHTML = ""; modal.onclick = null; if (onClose) onClose(); };
  modal.onclick = (e) => { if (e.target === modal || e.target.closest(".close")) close(); };
  return { el: $(".sheet", modal), close };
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
    <p class="note">Big-five leagues: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, from 1995/96 to 2024/25.</p>`);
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
];
function award(id) {
  if (store.data.badges[id]) return;
  store.data.badges[id] = dayNumber();
  store.save();
  const b = BADGES.find((x) => x[0] === id);
  if (b) setTimeout(() => toast(`Badge unlocked: ${b[1]}`, "good", 2600), 900);
}

/* ---------- finishing a daily puzzle ---------- */
const DAILY_GAMES = ["top10", "lineup", "hotcold", "career", "grid", "whoami"];
/** Records a finished daily puzzle: stats, streak badges, online leaderboard. */
function finishDaily(game, day, won, pts) {
  const st = store.record(game, day, won);
  const state = store.daily(game, day);
  if (state) { state.pts = pts; store.setDaily(game, day, state); }
  if (won) award("first_win");
  if (st.streak >= 3) award("streak3");
  if (st.streak >= 7) award("streak7");
  if (st.streak >= 30) award("streak30");
  if (DAILY_GAMES.every((g) => (store.daily(g, day) || {}).done)) award("full_card");
  if (window.ONLINE) { window.ONLINE.submit(game, day, pts, won); window.ONLINE.track("finish", game); }
}
/** Practice results only count for head-to-head rooms. */
function finishPractice(game, pts) {
  if (window.ONLINE) window.ONLINE.track("finish", game);
  const c = PR[game] && PR[game].challenge;
  if (c && c.room && window.ONLINE) window.ONLINE.roomResult(c.room, pts);
}

/* ---------- animated result card (image) ---------- */
const CARD_COLORS = { g: "#2fa463", y: "#f2c230", r: "#d3263a", x: "#56685c", s: "#f2c230" };
/**
 * Shows the result as an image card that animates in, ready to share as a picture.
 * opts: { game, title, score, sub, squares: ["g"|"y"|"r"|"x"...], cols }
 */
async function showCard(opts) {
  const g = GAMES[opts.game];
  const W = 1080, H = 1350;
  const { el, close } = sheet(`<div class="head"><div><h2>Your result card</h2><p>Share it as a picture.</p></div><button class="close" aria-label="Close">${I.close}</button></div>
    <div class="cardwrap"><canvas width="${W}" height="${H}"></canvas></div>
    <div class="actions" style="justify-content:center"></div>`);
  const cv = $("canvas", el);
  const ctx = cv.getContext("2d");
  try { await Promise.all(["800 100px 'Barlow Condensed'", "600 40px 'Barlow'", "400 40px 'Barlow'"].map((f) => document.fonts.load(f))); } catch (e) { /* fallback fonts */ }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  const dur = reduce ? 1 : 1400;
  function draw(t) {
    const k = Math.min(1, (t - t0) / dur);
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    // Pitch background
    ctx.fillStyle = "#10281c";
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? "#12301f" : "#10281c"; ctx.fillRect(0, i * 150, W, 150); }
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W / 2, H + 40, 260, Math.PI, 0); ctx.stroke();
    ctx.strokeRect(40, 40, W - 80, H - 80);
    // Header
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 54px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.fillText("Football Brain", 90, 140);
    ctx.fillStyle = g.color;
    ctx.fillRect(90, 175, 10, 70);
    ctx.font = "800 64px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.fillText(g.title, 120, 232);
    ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.font = "400 36px 'Barlow', sans-serif";
    ctx.fillText(opts.mode === "daily" ? `Matchday ${dayNumber()}` : "Practice", 120, 290);
    // Big score, counting up
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 300px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    const sc = String(opts.score);
    const m = sc.match(/^(\d+)(.*)$/);
    const shown = m ? Math.round(+m[1] * ease(Math.min(1, k * 1.4))) + m[2] : sc;
    ctx.fillText(shown, 90, 610);
    // Title lines (wrapped)
    ctx.font = "600 44px 'Barlow', sans-serif";
    ctx.fillStyle = "#e8f0ea";
    const words = String(opts.title || "").split(" ");
    let line = "", y = 700;
    for (const w of words) {
      if (ctx.measureText(line + w).width > W - 180) { ctx.fillText(line, 90, y); line = ""; y += 58; if (y > 820) break; }
      line += w + " ";
    }
    if (y <= 820) ctx.fillText(line, 90, y);
    // Squares pop in one after another
    const sq = opts.squares || [];
    const cols = opts.cols || Math.min(sq.length, 11);
    const size = Math.min(78, Math.floor((W - 180 - (cols - 1) * 14) / cols));
    sq.forEach((c, i) => {
      const local = Math.max(0, Math.min(1, (k * (sq.length + 6) - i) / 6));
      if (local <= 0) return;
      const s = size * ease(local);
      const col = i % cols, row = Math.floor(i / cols);
      const x = 90 + col * (size + 14) + (size - s) / 2;
      const yy = 900 + row * (size + 14) + (size - s) / 2;
      ctx.fillStyle = CARD_COLORS[c] || c;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, yy, s, s, 12) : ctx.rect(x, yy, s, s);
      ctx.fill();
    });
    if (opts.sub) {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.font = "400 36px 'Barlow', sans-serif";
      ctx.fillText(opts.sub, 90, 1180);
    }
    ctx.fillStyle = "#f2c230";
    ctx.font = "600 34px 'Barlow', sans-serif";
    ctx.fillText("sooforce.github.io/football-games", 90, 1250);
    if (k < 1) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  const acts = $(".actions", el);
  acts.append(button("Share image", I.image, "primary", () => shareCanvas(cv, `${g.title} result`)));
  acts.append(button("Share as text", I.share, "", () => share(opts.text)));
  return close;
}
function shareCanvas(cv, title) {
  const dataUrl = cv.toDataURL("image/png");
  try {
    if (window.AndroidBridge && window.AndroidBridge.shareImage) return window.AndroidBridge.shareImage(dataUrl.split(",")[1], title);
  } catch (e) { /* fall through */ }
  cv.toBlob((blob) => {
    const file = new File([blob], "football-brain.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title }).catch(() => {});
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "football-brain.png";
      a.click();
      toast("Image saved");
    }
  });
}
/** Buttons shown under every finished puzzle. */
function resultActions(game, mode, card, practiceKey) {
  const act = h(`<div class="actions"></div>`);
  act.append(button("Share result", I.share, "primary", () => showCard({ ...card, game, mode })));
  if (mode === "practice" && practiceKey != null) act.append(challengeButton(game, practiceKey, card.scoreText || String(card.score)));
  return act;
}

/* ================= HOME ================= */
function renderHome() {
  const day = dayNumber();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  app.innerHTML = "";
  const head = h(`<section class="matchday" aria-label="Matchday ${day}"><div class="num">${day}</div>
      <div><div class="word">Matchday</div><div class="date">${today}</div><div class="next">New puzzles in <span>${countdownText()}</span></div></div></section>`);
  app.append(head);
  startCountdown($(".next span", head));
  const done = DAILY_GAMES.filter((g) => (store.daily(g, day) || {}).done).length;
  app.append(h(`<div class="progress"><div class="bar"><i style="width:${(done / DAILY_GAMES.length) * 100}%"></i></div><span>${done} of ${DAILY_GAMES.length} daily puzzles done</span></div>`));
  const nav = h(`<nav class="fixtures"></nav>`);
  for (const id of [...DAILY_GAMES, "higherlower"]) {
    const g = GAMES[id];
    nav.append(h(`<a class="fixture" href="#/${id}"><span class="ico" style="background:${g.color}">${g.icon}</span>
      <span><h2>${esc(g.title)}</h2><p>${esc(g.desc)}</p></span>${g.status ? g.status(day) : ""}</a>`));
  }
  app.append(h(`<h3 class="section">Daily puzzles and endless mode</h3>`));
  app.append(nav);
  app.append(h(`<h3 class="section">Play with others</h3>`));
  app.append(h(`<nav class="tiles">
    <a class="tile-link" href="#/leaderboard">${I.trophy}<b>Leaderboard</b><span>Today and this week</span></a>
    <a class="tile-link" href="#/h2h">${I.swords}<b>Head-to-head</b><span>Same puzzle, live</span></a>
    <a class="tile-link" href="#/badges">${I.badge}<b>Badges</b><span>${Object.keys(store.data.badges).length} of ${BADGES.length}</span></a>
  </nav>`));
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

/* ================= STATS, BADGES, SETTINGS ================= */
function renderStats() {
  app.innerHTML = "";
  app.append(h(`<h1 class="page-title">Your record</h1>`));
  app.append(h(`<p class="note">Daily puzzles only, saved on this device.</p>`));
  const today = dayNumber();
  for (const g of DAILY_GAMES) {
    const st = store.stat(g);
    const pct = st.played ? Math.round((100 * st.wins) / st.played) : 0;
    const streak = st.lastWin === today || st.lastWin === today - 1 ? st.streak : 0;
    app.append(h(`<section class="statblock" style="--game:${GAMES[g].color}"><h2><i></i>${esc(GAMES[g].title)}</h2><div class="statgrid">
      <div><b>${st.played}</b><span>Played</span></div><div><b>${pct}%</b><span>Won</span></div>
      <div><b>${streak}</b><span>Streak</span></div><div><b>${st.best}</b><span>Best streak</span></div></div></section>`));
  }
  app.append(h(`<section class="statblock" style="--game:${GAMES.higherlower.color}"><h2><i></i>Higher or Lower</h2><div class="statgrid">
    <div><b>${store.data.best.hl || 0}</b><span>Best run</span></div><div><b>${store.data.best.hlGames || 0}</b><span>Runs played</span></div><div></div><div></div></div></section>`));
  app.append(settingsBlock());
  app.append(footer());
}
function settingsBlock() {
  const el = h(`<section class="statblock settings"><h2>Settings</h2>
    <label class="field"><span>Nickname for leaderboards and challenges</span><input type="text" maxlength="16" placeholder="Choose a nickname" value="${esc(store.data.nick || "")}"></label>
    <div class="reminder" hidden><label class="toggle"><input type="checkbox"><span>Daily reminder</span></label><input type="time" value="${esc(store.data.remindAt || "09:00")}"></div>
    <button class="btn quiet danger" data-reset>Reset all progress on this device</button></section>`);
  const nick = $("input[type=text]", el);
  nick.addEventListener("change", () => {
    const v = nick.value.trim().replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16);
    nick.value = v;
    store.data.nick = v;
    store.save();
    toast(v ? `Nickname saved: ${v}` : "Nickname removed");
  });
  if (window.AndroidBridge && window.AndroidBridge.setReminder) {
    const box = $(".reminder", el);
    box.hidden = false;
    const cb = $("input[type=checkbox]", box);
    const tm = $("input[type=time]", box);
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
  $("[data-reset]", el).onclick = () => {
    if (!confirm("Delete all your stats, streaks and badges on this device?")) return;
    const nickname = store.data.nick, device = store.data.device;
    store.data = { nick: nickname, device };
    store.save();
    store.load();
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
function route() {
  clearInterval(tickTimer);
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
  if (GAMES[page]) {
    GAMES[page].render(mode, parts);
    if (window.ONLINE) window.ONLINE.track("start", page);
  }
  else if (page === "stats") renderStats();
  else if (page === "badges") renderBadges();
  else if ((page === "leaderboard" || page === "h2h" || page === "usage") && window.ONLINE) window.ONLINE.render(page, parts);
  else renderHome();
}

document.addEventListener("DOMContentLoaded", async () => {
  $("#backBtn").innerHTML = I.back;
  $("#statsBtn").innerHTML = I.stats;
  $("#backBtn").onclick = () => (location.hash = "#/");
  $("#statsBtn").onclick = () => (location.hash = "#/stats");
  window.addEventListener("hashchange", route);
  store.load();
  try {
    await loadData();
    route();
    if (window.ONLINE) window.ONLINE.trackVisit();
  } catch (e) {
    app.innerHTML = `<div class="loading">The game data didn't load. Check your connection and reopen the app.</div>`;
    console.error(e);
  }
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.AndroidBridge) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});
