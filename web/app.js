/* Football Brain: daily football puzzles. Plain JavaScript, no build step. */
"use strict";

const SITE_URL = "https://sooforce.github.io/football-games/";
const LAUNCH = new Date(2026, 11, 1); // puzzle #1 = 1 Dec 2026 (local time)
const TOP10_LIVES = 3;
const LINEUP_TRIES = 6;
const LINEUP_PASS = 8; // solve at least 8 of 11 to keep your streak

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");
const S = {}; // loaded data

/* ---------- helpers ---------- */
function fold(s) {
  return String(s || "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/ø/g, "o").replace(/Ø/g, "O").replace(/ß/g, "ss").replace(/[łŁ]/g, "l")
    .replace(/[đĐ]/g, "d").replace(/æ/g, "ae").replace(/ı/g, "i")
    .toLowerCase();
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
function toast(msg, tone = "", ms = 1800) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast " + tone;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), ms);
}
function share(text) {
  try {
    if (window.AndroidBridge && window.AndroidBridge.share) return window.AndroidBridge.share(text);
  } catch (e) { /* fall through */ }
  if (navigator.share) {
    navigator.share({ text }).catch(() => {});
    return;
  }
  const done = () => toast("Result copied, paste it anywhere");
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => prompt("Copy your result:", text));
  else prompt("Copy your result:", text);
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
};
const SHIRT = '<svg viewBox="0 0 50 46"><path class="shirt-body" stroke="rgba(0,0,0,.14)" stroke-width="1" d="M17 2 8 6 1 14l6 7 4-3v26h28V18l4 3 6-7-7-8-9-4c-2 4-5 6-8 6s-6-2-8-6z"/></svg>';
const PITCH_LINES = '<svg class="lines" viewBox="0 0 68 90" preserveAspectRatio="none" fill="none" stroke="rgba(255,255,255,.5)" stroke-width=".5"><rect x="2" y="2" width="64" height="86"/><path d="M14 88V72h40v16M25 88v-5h18v5"/><path d="M27 72a8 8 0 0 0 14 0"/><path d="M25 2a9 9 0 0 0 18 0"/><circle cx="34" cy="77.5" r=".6" fill="rgba(255,255,255,.6)"/></svg>';
const longDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/* ---------- storage ---------- */
const store = {
  key: "football-brain:v1",
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { this.data = {}; }
    this.data.daily = this.data.daily || {};
    this.data.stats = this.data.stats || {};
    return this.data;
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  },
  daily(game, day) { return this.data.daily[`${game}:${day}`]; },
  setDaily(game, day, state) { this.data.daily[`${game}:${day}`] = state; this.save(); },
  stat(game) {
    return (this.data.stats[game] = this.data.stats[game] || { played: 0, wins: 0, streak: 0, best: 0, last: null, lastWin: null });
  },
  record(game, day, won) {
    const st = this.stat(game);
    if (st.last === day) return;
    st.played++;
    st.last = day;
    if (won) {
      st.wins++;
      st.streak = st.lastWin === day - 1 ? st.streak + 1 : 1;
      st.lastWin = day;
      st.best = Math.max(st.best, st.streak);
    } else {
      st.streak = 0;
    }
    this.save();
  },
};

/* ---------- data ---------- */
async function loadData() {
  const get = (f) => fetch(`data/${f}`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  const [pl, t10, lu, hc] = await Promise.all([get("players.json"), get("top10.json"), get("lineups.json"), get("hotcold.json")]);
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
}
function puzzleIndex(order, day) {
  const n = order.length;
  return order[(((day - 1) % n) + n) % n];
}

/* ---------- player search ---------- */
function searchBox({ placeholder, onPick, filter, disabled }) {
  const wrap = h(`<div class="search">${I.lens}<input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}" ${disabled ? "disabled" : ""}><div class="results" hidden></div></div>`);
  const input = $("input", wrap);
  const box = $(".results", wrap);
  let items = [];
  let sel = 0;
  function render() {
    const q = fold(input.value.trim());
    if (q.length < 2) { box.hidden = true; return; }
    const qt = q.split(/\s+/);
    items = [];
    for (const p of S.players) {
      if (filter && !filter(p)) continue;
      const ok = qt.every((t) => p.tokens.some((w) => w.startsWith(t)) || p.key.includes(t));
      if (!ok) continue;
      const exact = p.tokens.some((w) => w === qt[qt.length - 1]) ? 1 : 0;
      items.push([exact, p.fm, p]);
    }
    items.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    items = items.slice(0, 7).map((x) => x[2]);
    sel = 0;
    if (!items.length) {
      box.innerHTML = `<button disabled><span></span><span class="meta">No player with that name in the database</span></button>`;
      box.hidden = false;
      return;
    }
    box.innerHTML = items.map((p, i) => `<button data-i="${i}" class="${i === sel ? "sel" : ""}"><span>${flagOf(p.nat)}</span><span class="nm">${esc(p.n)}</span><span class="meta">${esc(p.p2 || p.pos)}${p.by ? ", born " + p.by : ""}</span></button>`).join("");
    box.hidden = false;
  }
  function pick(i) {
    const p = items[i];
    if (!p) return;
    input.value = "";
    box.hidden = true;
    onPick(p);
    input.focus();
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
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (b) pick(+b.dataset.i);
  });
  input.addEventListener("blur", () => setTimeout(() => (box.hidden = true), 150));
  return wrap;
}

/* ---------- shared UI ---------- */
function modeSwitch(game, mode) {
  const el = h(`<div class="seg" role="tablist"><button role="tab" data-m="daily" class="${mode === "daily" ? "on" : ""}">Today's puzzle</button><button role="tab" data-m="practice" class="${mode === "practice" ? "on" : ""}">Practice</button></div>`);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) location.hash = `#/${game}${b.dataset.m === "practice" ? "/practice" : ""}`;
  });
  return el;
}
function footer() {
  return h(`<p class="foot">Player stats: Transfermarkt data via <a href="https://github.com/salimt/football-datasets" target="_blank" rel="noopener">football-datasets</a> (seasons to 2024/25).<br>Line-ups: <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a>.<br>Fan-made game. Not affiliated with any club, league or federation.</p>`);
}
function countdownText() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((next - now) / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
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

/* ================= HOME ================= */
function renderHome() {
  const day = dayNumber();
  const res = (game) => {
    const st = store.daily(game, day);
    if (!st) return `<span class="res play">Play</span>`;
    if (!st.done) return `<span class="res part">Resume</span>`;
    if (game === "top10") return `<span class="res ${st.won ? "won" : "lost"}">${st.found.length}/10</span>`;
    if (game === "lineup") return `<span class="res ${st.won ? "won" : "lost"}">${st.status.filter((x) => x === "solved").length}/11</span>`;
    return st.won ? `<span class="res won">${st.guesses.length}</span>` : `<span class="res lost">–</span>`;
  };
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  app.innerHTML = "";
  const head = h(`<section class="matchday" aria-label="Matchday ${day}">
      <div class="num">${day}</div>
      <div><div class="word">Matchday</div><div class="date">${today}</div><div class="next">New puzzles in <span>${countdownText()}</span></div></div>
    </section>`);
  app.append(head);
  startCountdown($(".next span", head));
  app.append(h(`<nav class="fixtures">
    <a class="fixture" href="#/top10"><span class="ico" style="background:var(--g-top10)"><span style="font-family:var(--display);font-weight:800;font-size:28px;line-height:1">10</span></span>
      <span><h2>Top 10</h2><p>Name everyone in a top 10. Three wrong answers and you're sent off.</p></span>${res("top10")}</a>
    <a class="fixture" href="#/lineup"><span class="ico" style="background:var(--g-lineup)">${I.shirtIcon}</span>
      <span><h2>Line-Up</h2><p>Rebuild a famous starting XI, guessing each surname letter by letter.</p></span>${res("lineup")}</a>
    <a class="fixture" href="#/hotcold"><span class="ico" style="background:var(--g-hot)">${I.thermo}</span>
      <span><h2>Hot &amp; Cold</h2><p>Find the secret player. Each guess shows how close you are.</p></span>${res("hotcold")}</a>
  </nav>`));
  app.append(h(`<div class="howto"><p>Everyone gets the same three puzzles each day. Practice has hundreds more.</p></div>`));
  app.append(footer());
}

function question(game, color, title, sub, mode) {
  const kicker = mode === "daily" ? `${game}, matchday ${dayNumber()}` : `${game}, practice`;
  return h(`<header class="question" style="--game:${color}"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</header>`);
}
function finalBanner(won, score, outOf, title, text) {
  return h(`<div class="final ${won ? "win" : "loss"}"><div class="score">${score}${outOf ? `<small>/${outOf}</small>` : ""}</div><div><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`);
}
function button(label, icon, cls, fn) {
  const b = h(`<button class="btn ${cls}">${icon || ""}<span>${esc(label)}</span></button>`);
  b.onclick = fn;
  return b;
}

/* ================= TOP 10 ================= */
function renderTop10(mode) {
  const day = dayNumber();
  const lists = S.top10.lists;
  let idx, state;
  const fresh = () => ({ found: [], wrong: [], lives: TOP10_LIVES, done: false, won: false });
  if (mode === "daily") {
    idx = puzzleIndex(S.top10.order, day);
    state = store.daily("top10", day) || fresh();
  } else {
    idx = renderTop10.practiceIdx ?? (renderTop10.practiceIdx = Math.floor(Math.random() * lists.length));
    state = renderTop10.practiceState || (renderTop10.practiceState = fresh());
  }
  const L = lists[idx];
  const answerIds = new Set(L.answers.map((a) => a.id));
  const save = () => { if (mode === "daily") store.setDaily("top10", day, state); };
  let freshId = null;

  function guess(p) {
    if (state.done) return;
    if (state.found.includes(p.id) || state.wrong.includes(p.id)) { toast("You've already tried " + p.n); return; }
    if (answerIds.has(p.id)) {
      state.found.push(p.id);
      freshId = p.id;
      const a = L.answers.find((x) => x.id === p.id);
      toast(`${p.n} is number ${a.rank}`, "good");
      if (state.found.length === L.answers.length) { state.done = true; state.won = true; }
    } else {
      state.wrong.push(p.id);
      state.lives--;
      const card = state.lives === 2 ? "Yellow card" : state.lives === 1 ? "Second yellow" : "Red card";
      toast(`${card}: ${p.n} isn't in the top 10`, "bad");
      if (state.lives <= 0) { state.done = true; state.won = false; }
    }
    if (state.done && mode === "daily") store.record("top10", day, state.won);
    save();
    draw();
  }

  function shareText() {
    const n = state.found.length;
    const cards = state.wrong.map((_, i) => (i === 2 ? "🟥" : "🟨")).join("");
    return `Football Brain, Top 10, matchday ${day}\n${L.title}\n${"🟩".repeat(n)}${"⬜".repeat(10 - n)} ${n}/10 ${cards}\n${SITE_URL}`;
  }

  function draw() {
    app.innerHTML = "";
    app.append(modeSwitch("top10", mode));
    app.append(question("Top 10", "var(--g-top10)", L.title, L.sub, mode));
    const used = TOP10_LIVES - Math.max(state.lives, 0);
    const cards = [0, 1, 2].map((i) => `<span class="card-ico ${i < used ? (i === 2 ? "r" : "y") : ""}"></span>`).join("");
    const bookText = used === 0 ? "No bookings" : used === 1 ? "Booked" : used === 2 ? "On a yellow" : "Sent off";
    app.append(h(`<div class="statusbar"><div class="count">${state.found.length}<span>/10 found</span></div><div class="bookings" aria-label="${bookText}">${bookText}<span class="cards">${cards}</span></div></div>`));
    if (state.done) {
      const n = state.found.length;
      app.append(n === 10
        ? finalBanner(true, n, 10, "Perfect ten", "You named the whole list.")
        : finalBanner(false, n, 10, "Sent off", `You found ${n}. Here's the full list.`));
    } else {
      app.append(searchBox({ placeholder: "Type a player's name", onPick: guess }));
    }
    const ol = h(`<ol class="table"></ol>`);
    for (const a of L.answers) {
      const p = S.byId.get(a.id);
      const got = state.found.includes(a.id);
      const show = got || state.done;
      const val = a.value != null ? `${a.value}` : "";
      ol.append(h(`<li class="${got ? "found" : state.done ? "missed" : ""}${a.id === freshId ? " fresh" : ""}"><span class="pos">${a.rank}</span>
        <span class="who">${show ? `<span>${flagOf(p && p.nat)}</span><span>${esc(p ? p.n : "?")}</span>` : `<span class="empty"></span>`}</span>
        <span class="val">${show ? esc(val) : ""}</span></li>`));
    }
    app.append(ol);
    if (L.answers.some((a) => a.value != null)) app.append(h(`<p class="note">Numbers are ${esc(L.unit)}.</p>`));
    if (state.wrong.length) {
      app.append(h(`<div class="wrong">${state.wrong.map((id) => `<span>${esc((S.byId.get(id) || {}).n)}</span>`).join("")}</div>`));
    }
    const act = h(`<div class="actions"></div>`);
    if (state.done) act.append(button("Share result", I.share, "primary", () => share(shareText())));
    if (mode === "practice") {
      act.append(button("Next list", I.shuffle, "", () => { renderTop10.practiceIdx = null; renderTop10.practiceState = null; renderTop10("practice"); }));
      if (!state.done) act.append(button("Show answers", I.flag, "quiet", () => { state.done = true; state.won = false; draw(); }));
    }
    app.append(act);
    app.append(footer());
  }
  draw();
}

/* ================= LINE-UP ================= */
const SUFFIXES = new Set(["junior", "jr", "jr.", "filho", "neto", "sobrinho"]);
function answerOf(name) {
  const tokens = fold(name).replace(/[^a-z\s\-']/g, "").split(/\s+/).filter(Boolean);
  let t = tokens;
  if (t.length > 1 && SUFFIXES.has(t[t.length - 1])) t = t.slice(0, -1).slice(0, 1);
  else if (t.length > 1) t = t.slice(1);
  return t.join("").replace(/[^a-z]/g, "").toUpperCase();
}
function scoreWord(guess, answer) {
  const res = Array(answer.length).fill("x");
  const left = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) res[i] = "g";
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < answer.length; i++) {
    if (res[i] === "g") continue;
    if (left[guess[i]]) { res[i] = "y"; left[guess[i]]--; }
  }
  return res;
}
function shirt(num, country, extra = "") {
  return `<span class="shirt">${SHIRT}<span class="no">${num ?? ""}</span>${country ? `<span class="fl">${flagOf(country)}</span>` : ""}${extra}</span>`;
}

function renderLineup(mode) {
  const day = dayNumber();
  const all = S.lineups.lineups;
  let idx, state;
  const fresh = () => ({ tries: Array.from({ length: 11 }, () => []), status: Array(11).fill("open"), done: false, won: false });
  if (mode === "daily") {
    idx = puzzleIndex(S.lineups.order, day);
    state = store.daily("lineup", day) || fresh();
  } else {
    idx = renderLineup.practiceIdx ?? (renderLineup.practiceIdx = Math.floor(Math.random() * all.length));
    state = renderLineup.practiceState || (renderLineup.practiceState = fresh());
  }
  const LU = all[idx];
  const answers = LU.xi.map((p) => answerOf(p.name));
  const save = () => { if (mode === "daily") store.setDaily("lineup", day, state); };
  const solved = () => state.status.filter((s) => s === "solved").length;

  function checkDone() {
    if (state.status.every((s) => s !== "open")) {
      state.done = true;
      state.won = solved() >= LINEUP_PASS;
      if (mode === "daily") store.record("lineup", day, state.won);
    }
  }
  function shareText() {
    const sq = state.status.map((s, i) => (s === "solved" ? (state.tries[i].length === 1 ? "⭐" : "🟩") : "🟥")).join("");
    return `Football Brain, Line-Up, matchday ${day}\n${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}\n${sq} ${solved()}/11\n${SITE_URL}`;
  }

  function draw() {
    app.innerHTML = "";
    app.append(modeSwitch("lineup", mode));
    app.append(question("Line-Up", "var(--g-lineup)", LU.team, `${LU.comp} against ${LU.opponent}, ${longDate(LU.date)}`, mode));
    app.append(h(`<div class="statusbar"><div class="count">${solved()}<span>/11 named</span></div><div class="bookings">Tap a shirt to guess</div></div>`));
    if (state.done) {
      const n = solved();
      app.append(n === 11
        ? finalBanner(true, n, 11, "Full line-up", `Final score: ${LU.score}.`)
        : finalBanner(state.won, n, 11, state.won ? "Great memory" : "Not this time", `${state.won ? "" : `Name ${LINEUP_PASS} or more to keep your streak. `}Final score: ${LU.score}.`));
    }
    const pitch = h(`<div class="pitch">${PITCH_LINES}</div>`);
    LU.xi.forEach((p, i) => {
      const st = state.status[i];
      const label = st === "open" ? `<span class="nm len">${answers[i].length} letters</span>` : `<span class="nm">${esc(p.name)}</span>`;
      const b = h(`<button class="pl ${st}" style="left:${p.xy[0]}%;bottom:${p.xy[1]}%" aria-label="Shirt ${p.num}, ${esc(p.pos)}">${shirt(p.num, p.country)}${label}</button>`);
      b.onclick = () => openPlayer(i);
      pitch.append(b);
    });
    app.append(pitch);
    const act = h(`<div class="actions"></div>`);
    if (state.done) act.append(button("Share result", I.share, "primary", () => share(shareText())));
    if (mode === "practice") act.append(button("Next line-up", I.shuffle, "", () => { renderLineup.practiceIdx = null; renderLineup.practiceState = null; renderLineup("practice"); }));
    app.append(act);
    app.append(footer());
  }

  function openPlayer(i) {
    const p = LU.xi[i];
    const ans = answers[i];
    const tries = state.tries[i];
    let cur = "";
    let revealRow = -1;
    const modal = $("#modal");
    const tile = Math.max(18, Math.min(44, Math.floor((Math.min(window.innerWidth, 560) - 32) / ans.length) - 5));

    function keyColors() {
      const k = {};
      const rank = { x: 1, y: 2, g: 3 };
      for (const t of tries) scoreWord(t, ans).forEach((c, j) => { if (!k[t[j]] || rank[c] > rank[k[t[j]]]) k[t[j]] = c; });
      return k;
    }
    function paint() {
      const st = state.status[i];
      const rows = [];
      for (let r = 0; r < LINEUP_TRIES; r++) {
        let cells = "";
        if (r < tries.length) {
          const sc = scoreWord(tries[r], ans);
          for (let j = 0; j < ans.length; j++) cells += `<div class="tile ${sc[j]}">${tries[r][j]}</div>`;
        } else if (r === tries.length && st === "open") {
          for (let j = 0; j < ans.length; j++) cells += `<div class="tile ${cur[j] ? "f" : ""}">${cur[j] || ""}</div>`;
        } else {
          for (let j = 0; j < ans.length; j++) cells += `<div class="tile"></div>`;
        }
        rows.push(`<div class="wr${r === revealRow ? " reveal" : ""}">${cells}</div>`);
      }
      const kc = keyColors();
      const krow = (letters) => [...letters].map((c) => `<button data-k="${c}" class="${kc[c] || ""}">${c}</button>`).join("");
      const done = st !== "open";
      const one = !p.name.trim().includes(" ");
      modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Guess shirt ${p.num}">
        <div class="grab"></div>
        <div class="head">${shirt(p.num, "")}<div><h2>${flagOf(p.country)} ${esc(countryName(p.country))}</h2><p>${esc(p.pos)}. ${one ? "Known by one name" : "Surname"}, ${ans.length} letters.</p></div>
          <button class="close" aria-label="Close">${I.close}</button></div>
        <div class="board" style="--tile:${tile}px">${rows.join("")}</div>
        ${done ? `<div class="reveal-name ${st}"><b>${esc(p.name)}</b><span>${st === "solved" ? `Named in ${tries.length} ${tries.length === 1 ? "try" : "tries"}` : esc(p.full)}</span></div>` : `
        <div class="legend"><span><i style="background:var(--pitch)"></i>Right spot</span><span><i style="background:var(--yellow)"></i>In the name</span><span><i style="background:#7d8d83"></i>Not in it</span></div>
        <div class="kb">
          <div class="kr">${krow("QWERTYUIOP")}</div>
          <div class="kr">${krow("ASDFGHJKL")}</div>
          <div class="kr"><button class="wide" data-k="ENTER">Enter</button>${krow("ZXCVBNM")}<button class="wide" data-k="BACK" aria-label="Delete">${I.bksp}</button></div>
        </div>
        <div class="actions" style="justify-content:center"><button class="btn quiet" data-k="GIVEUP">${I.flag}<span>Reveal this player</span></button></div>`}
      </div>`;
    }
    function press(k) {
      if (state.status[i] !== "open") return;
      revealRow = -1;
      if (k === "BACK") cur = cur.slice(0, -1);
      else if (k === "ENTER") {
        if (cur.length !== ans.length) {
          $(`.board .wr:nth-child(${tries.length + 1})`, modal)?.classList.add("shake");
          toast(`The name has ${ans.length} letters`);
          return;
        }
        tries.push(cur);
        revealRow = tries.length - 1;
        cur = "";
        if (tries[tries.length - 1] === ans) state.status[i] = "solved";
        else if (tries.length >= LINEUP_TRIES) state.status[i] = "failed";
        checkDone();
        save();
      } else if (k === "GIVEUP") {
        state.status[i] = "failed";
        checkDone();
        save();
      } else if (/^[A-Z]$/.test(k) && cur.length < ans.length) cur += k;
      paint();
    }
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") return close();
      if (e.key === "Enter") press("ENTER");
      else if (e.key === "Backspace") press("BACK");
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
      else return;
      e.preventDefault();
    }
    function close() {
      modal.hidden = true;
      modal.innerHTML = "";
      document.removeEventListener("keydown", onKey);
      window._modalKey = null;
      draw();
    }
    modal.onclick = (e) => {
      if (e.target === modal || e.target.closest(".close")) return close();
      const b = e.target.closest("button[data-k]");
      if (b) press(b.dataset.k);
    };
    if (window._modalKey) document.removeEventListener("keydown", window._modalKey);
    window._modalKey = onKey;
    document.addEventListener("keydown", onKey);
    modal.hidden = false;
    paint();
  }
  draw();
}

/* ================= HOT & COLD ================= */
const rankCache = new Map();
function similarity(a, b) {
  if (a.id === b.id) return 1e9;
  let s = 0;
  let overlap = 0;
  const shared = new Set();
  for (const [ca, fa, ta] of a.cl) {
    for (const [cb, fb, tb] of b.cl) {
      if (ca !== cb) continue;
      shared.add(ca);
      const o = Math.min(ta, tb) - Math.max(fa, fb) + 1;
      if (o > 0) overlap += o;
    }
  }
  if (overlap > 0) s += 30 + Math.min(overlap, 10) * 4;
  s += Math.min(shared.size, 3) * 10;
  if (a.nat && a.nat === b.nat) s += 18;
  if (a.pos === b.pos) s += 8;
  if (a.p2 && a.p2 === b.p2) s += 5;
  if (a.by && b.by) s += Math.max(0, 10 - 2 * Math.abs(a.by - b.by));
  const lg = a.lg.filter((x) => b.lg.includes(x)).length;
  s += Math.min(lg, 3) * 3;
  return s;
}
function ranking(secretId) {
  if (rankCache.has(secretId)) return rankCache.get(secretId);
  const sec = S.byId.get(secretId);
  const scored = S.players.map((p) => [similarity(sec, p), p.fm, p.id]);
  scored.sort((x, y) => y[0] - x[0] || y[1] - x[1]);
  const m = new Map();
  scored.forEach((x, i) => m.set(x[2], i + 1));
  rankCache.set(secretId, m);
  return m;
}
const HEAT = [[1, "#1f7a45", "✅"], [10, "#d3263a", "🔥"], [50, "#e8731f", "🟧"], [250, "#d9a20f", "🟨"], [1000, "#4c97c9", "🟦"], [Infinity, "#5d7aa8", "🧊"]];
const heat = (rank) => HEAT.find((x) => rank <= x[0]);

function renderHotCold(mode) {
  const day = dayNumber();
  let secretId, state;
  const fresh = () => ({ guesses: [], hints: 0, done: false, won: false });
  if (mode === "daily") {
    const order = shuffleSeeded(S.secrets, 7);
    secretId = order[(day - 1 + order.length * 100) % order.length];
    state = store.daily("hotcold", day) || fresh();
  } else {
    secretId = renderHotCold.practiceId ?? (renderHotCold.practiceId = S.secrets[Math.floor(Math.random() * S.secrets.length)]);
    state = renderHotCold.practiceState || (renderHotCold.practiceState = fresh());
  }
  const secret = S.byId.get(secretId);
  const N = S.players.length;
  const save = () => { if (mode === "daily") store.setDaily("hotcold", day, state); };
  let latest = null;

  function clues() {
    const longest = secret.cl.slice().sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[0];
    return [
      `${flagOf(secret.nat)} ${countryName(secret.nat)}`,
      { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" }[secret.pos] + (secret.p2 ? ` (${secret.p2})` : ""),
      longest ? `Played for ${S.clubs[longest[0]]}` : `Born in ${secret.by}`,
    ];
  }
  function guess(p) {
    if (state.done) return;
    if (state.guesses.includes(p.id)) { toast("You've already tried " + p.n); return; }
    state.guesses.push(p.id);
    latest = p.id;
    if (p.id === secretId) {
      state.done = true;
      state.won = true;
      if (mode === "daily") store.record("hotcold", day, true);
    }
    save();
    draw();
  }
  function shareText() {
    const r = ranking(secretId);
    const trail = state.guesses.map((id) => heat(r.get(id))[2]).join("");
    const head = state.won
      ? `Found in ${state.guesses.length} ${state.guesses.length === 1 ? "guess" : "guesses"}${state.hints ? `, ${state.hints} ${state.hints > 1 ? "clues" : "clue"}` : ""}`
      : `Gave up after ${state.guesses.length} guesses`;
    return `Football Brain, Hot & Cold, matchday ${day}\n${head}\n${[...trail].slice(-30).join("")}\n${SITE_URL}`;
  }
  function row(id, r, cls = "") {
    const p = S.byId.get(id);
    const rk = r.get(id);
    const [, col] = heat(rk);
    const w = Math.max(3, 100 * (1 - Math.log(rk) / Math.log(N)));
    return `<div class="gr ${cls}" style="--heat:${col}"><span class="fill" style="width:${w}%"></span>
      <span class="nm"><span>${flagOf(p.nat)}</span><span>${esc(p.n)}</span></span><span class="rk">${rk === 1 ? "Found" : "#" + rk.toLocaleString("en-GB")}</span></div>`;
  }
  function draw() {
    const r = ranking(secretId);
    app.innerHTML = "";
    app.append(modeSwitch("hotcold", mode));
    app.append(question("Hot & Cold", "var(--g-hot)", "Who is the secret player?",
      `Guess anyone. Each guess is ranked against all ${N.toLocaleString("en-GB")} players: #1 is the answer. Team-mates, shared clubs, nationality, position and age bring you closer.`, mode));
    app.append(h(`<div><div class="scale">${HEAT.slice().reverse().map((x) => `<i style="background:${x[1]}"></i>`).join("")}</div><div class="scale-labels"><span>Cold</span><span>Warm</span><span>Hot</span></div></div>`));
    if (state.done) {
      app.append(state.won
        ? finalBanner(true, state.guesses.length, null, `${secret.n}`, `Found in ${state.guesses.length} ${state.guesses.length === 1 ? "guess" : "guesses"}.`)
        : finalBanner(false, "?", null, secret.n, "That was the secret player. New one tomorrow."));
    } else {
      app.append(searchBox({ placeholder: "Guess a player", onPick: guess }));
    }
    const cl = clues();
    if (state.hints || state.done) {
      const shown = state.done ? cl : cl.slice(0, state.hints);
      app.append(h(`<div class="clues">${shown.map((x) => `<span class="clue">${esc(x)}</span>`).join("")}</div>`));
    }
    const act = h(`<div class="actions" style="margin-top:0"></div>`);
    if (!state.done) {
      if (state.hints < cl.length) act.append(button(`Get a clue (${cl.length - state.hints} left)`, I.bulb, "", () => { state.hints++; save(); draw(); }));
      if (state.guesses.length >= 3) act.append(button("Give up", I.flag, "quiet", () => {
        if (!confirm("Reveal the secret player?")) return;
        state.done = true;
        state.won = false;
        if (mode === "daily") store.record("hotcold", day, false);
        save();
        draw();
      }));
    } else act.append(button("Share result", I.share, "primary", () => share(shareText())));
    if (mode === "practice") act.append(button("Next player", I.shuffle, "", () => { renderHotCold.practiceId = null; renderHotCold.practiceState = null; renderHotCold("practice"); }));
    app.append(act);

    if (state.guesses.length) {
      const last = latest ?? state.guesses[state.guesses.length - 1];
      if (!state.done) {
        app.append(h(`<div class="label">Your last guess</div>`));
        app.append(h(`<div class="thermo">${row(last, r, "latest")}</div>`));
      }
      app.append(h(`<div class="label">All guesses, closest first</div>`));
      const sorted = state.guesses.slice().sort((a, b) => r.get(a) - r.get(b));
      app.append(h(`<div class="thermo">${sorted.map((id) => row(id, r)).join("")}</div>`));
    }
    app.append(footer());
  }
  draw();
}

/* ================= STATS ================= */
function renderStats() {
  app.innerHTML = "";
  app.append(h(`<h1 class="page-title">Your record</h1>`));
  app.append(h(`<p class="note">Today's puzzles only, saved on this device.</p>`));
  const games = [["top10", "Top 10", "var(--g-top10)"], ["lineup", "Line-Up", "var(--g-lineup)"], ["hotcold", "Hot & Cold", "var(--g-hot)"]];
  const today = dayNumber();
  for (const [g, label, col] of games) {
    const st = store.stat(g);
    const pct = st.played ? Math.round((100 * st.wins) / st.played) : 0;
    const streak = st.lastWin === today || st.lastWin === today - 1 ? st.streak : 0;
    app.append(h(`<section class="statblock" style="--game:${col}"><h2><i></i>${label}</h2><div class="statgrid">
      <div><b>${st.played}</b><span>Played</span></div><div><b>${pct}%</b><span>Won</span></div>
      <div><b>${streak}</b><span>Streak</span></div><div><b>${st.best}</b><span>Best streak</span></div></div></section>`));
  }
  app.append(h(`<p class="note" style="margin-top:14px">You win Top 10 by naming all ten, Line-Up by naming ${LINEUP_PASS} or more, and Hot &amp; Cold by finding the player.</p>`));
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
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const page = parts[0] || "";
  const mode = parts[1] === "practice" ? "practice" : "daily";
  $("#backBtn").hidden = page === "";
  window.scrollTo(0, 0);
  if (page === "top10") renderTop10(mode);
  else if (page === "lineup") renderLineup(mode);
  else if (page === "hotcold") renderHotCold(mode);
  else if (page === "stats") renderStats();
  else renderHome();
}

$("#backBtn").innerHTML = I.back;
$("#statsBtn").innerHTML = I.stats;
$("#backBtn").onclick = () => (location.hash = "#/");
$("#statsBtn").onclick = () => (location.hash = "#/stats");
window.addEventListener("hashchange", route);

(async function start() {
  store.load();
  try {
    await loadData();
    route();
  } catch (e) {
    app.innerHTML = `<div class="loading">Couldn't load the game data. Check your connection and try again.</div>`;
    console.error(e);
  }
  if ("serviceWorker" in navigator && location.protocol === "https:" && !window.AndroidBridge) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
