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
function toast(msg, ms = 1800) {
  const t = $("#toast");
  t.textContent = msg;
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
  const done = () => toast("Result copied. Paste it anywhere!");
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
  const wrap = h(`<div class="search"><input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(placeholder)}" ${disabled ? "disabled" : ""}><div class="results" hidden></div></div>`);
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
      box.innerHTML = `<button disabled><span class="muted">No player found</span></button>`;
      box.hidden = false;
      return;
    }
    box.innerHTML = items.map((p, i) => `<button data-i="${i}" class="${i === sel ? "sel" : ""}"><span>${flagOf(p.nat)}</span><span>${esc(p.n)}</span><span class="meta">${esc(p.p2 || p.pos)}${p.by ? " · b. " + p.by : ""}</span></button>`).join("");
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
  const el = h(`<div class="mode"><button data-m="daily" class="${mode === "daily" ? "on" : ""}">Daily #${dayNumber()}</button><button data-m="practice" class="${mode === "practice" ? "on" : ""}">Practice</button></div>`);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) location.hash = `#/${game}${b.dataset.m === "practice" ? "/practice" : ""}`;
  });
  return el;
}
function footer() {
  return h(`<p class="foot">Stats: Transfermarkt data via <a href="https://github.com/salimt/football-datasets" target="_blank" rel="noopener">football-datasets</a> (seasons to 2024/25).<br>Line-ups: <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a>.<br>Fan-made game. Not affiliated with any club, league or federation.</p>`);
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
  const status = (game) => {
    const st = store.daily(game, day);
    if (!st || !st.done) return st ? `<span class="status">In progress</span>` : `<span class="status">Play</span>`;
    return st.won ? `<span class="status done">Done ✓</span>` : `<span class="status lost">Done</span>`;
  };
  app.innerHTML = "";
  app.append(h(`<section class="hero"><h1>Daily #${day}</h1><p>Three football puzzles, new every day. How good is your ball knowledge?</p></section>`));
  app.append(h(`<div class="cards">
    <a class="card" href="#/top10">${status("top10")}<div class="emoji">🔟</div><h2>Top 10</h2><p class="muted small">Name the top 10 of a football list. ${TOP10_LIVES} wrong answers and you're out.</p></a>
    <a class="card" href="#/lineup">${status("lineup")}<div class="emoji">📋</div><h2>Line-Up</h2><p class="muted small">Rebuild a famous starting XI, one player at a time, Wordle-style.</p></a>
    <a class="card" href="#/hotcold">${status("hotcold")}<div class="emoji">🔥</div><h2>Hot &amp; Cold</h2><p class="muted small">Find the secret player. Every guess tells you how close you are.</p></a>
  </div>`));
  const cd = h(`<p class="countdown">Next puzzles in <b>${countdownText()}</b></p>`);
  app.append(cd);
  startCountdown($("b", cd));
  app.append(footer());
}

/* ================= TOP 10 ================= */
function renderTop10(mode) {
  const day = dayNumber();
  const lists = S.top10.lists;
  let idx, state;
  if (mode === "daily") {
    idx = puzzleIndex(S.top10.order, day);
    state = store.daily("top10", day) || { found: [], wrong: [], lives: TOP10_LIVES, done: false, won: false };
  } else {
    idx = renderTop10.practiceIdx ?? (renderTop10.practiceIdx = Math.floor(Math.random() * lists.length));
    state = renderTop10.practiceState || (renderTop10.practiceState = { found: [], wrong: [], lives: TOP10_LIVES, done: false, won: false });
  }
  const L = lists[idx];
  const answerIds = new Set(L.answers.map((a) => a.id));
  const save = () => { if (mode === "daily") store.setDaily("top10", day, state); };

  function guess(p) {
    if (state.done) return;
    if (state.found.includes(p.id) || state.wrong.includes(p.id)) { toast("Already guessed"); return; }
    if (answerIds.has(p.id)) {
      state.found.push(p.id);
      toast(`✅ ${p.n}`);
      if (state.found.length === L.answers.length) { state.done = true; state.won = true; }
    } else {
      state.wrong.push(p.id);
      state.lives--;
      toast(`❌ ${p.n} isn't in the top 10`);
      if (state.lives <= 0) { state.done = true; state.won = false; }
    }
    if (state.done && mode === "daily") store.record("top10", day, state.won);
    save();
    draw();
  }

  function shareText() {
    const n = state.found.length;
    return `Football Brain · Top 10 #${day}\n${L.title}\n${"🟩".repeat(n)}${"⬛".repeat(10 - n)} ${n}/10\n${"❤️".repeat(Math.max(state.lives, 0))}${"🖤".repeat(TOP10_LIVES - Math.max(state.lives, 0))}\n${SITE_URL}`;
  }

  function draw() {
    app.innerHTML = "";
    app.append(modeSwitch("top10", mode));
    app.append(h(`<div class="qbox"><div class="tag">Top 10</div><h1>${esc(L.title)}</h1><div class="muted small">${esc(L.sub)}</div></div>`));
    const hearts = "❤️".repeat(Math.max(state.lives, 0)) + "🖤".repeat(TOP10_LIVES - Math.max(state.lives, 0));
    app.append(h(`<div class="row"><b>${state.found.length}/10 found</b><div class="lives" aria-label="${state.lives} lives left">${hearts}</div></div>`));
    if (!state.done) app.append(searchBox({ placeholder: "Type a player's name…", onPick: guess }));
    const slots = h(`<div class="slots"></div>`);
    for (const a of L.answers) {
      const p = S.byId.get(a.id);
      const got = state.found.includes(a.id);
      const show = got || state.done;
      const val = a.value != null ? `${a.value} ${L.unit}` : "";
      slots.append(h(`<div class="slot ${got ? "found" : state.done ? "missed" : ""}"><span class="rk">${a.rank}</span><span>${show ? `${flagOf(p && p.nat)} ${esc(p ? p.n : "?")}` : ""}</span><span class="val">${show ? esc(val) : ""}</span></div>`));
    }
    if (state.done) {
      app.append(h(`<div class="result ${state.won ? "win" : "loss"}"><div class="big">${state.won ? "Perfect 10! 🏆" : `${state.found.length}/10`}</div><div class="muted">${state.won ? "You found every answer." : "Out of lives. Here's the full list."}</div></div>`));
    }
    app.append(slots);
    if (state.wrong.length) {
      app.append(h(`<div class="wrong">${state.wrong.map((id) => `<span>✗ ${esc((S.byId.get(id) || {}).n)}</span>`).join("")}</div>`));
    }
    const btns = h(`<div class="btns"></div>`);
    if (state.done) {
      const sb = h(`<button class="btn primary">Share result</button>`);
      sb.onclick = () => share(shareText());
      btns.append(sb);
    }
    if (mode === "practice") {
      const nb = h(`<button class="btn">New list</button>`);
      nb.onclick = () => { renderTop10.practiceIdx = null; renderTop10.practiceState = null; renderTop10("practice"); };
      btns.append(nb);
      if (!state.done) {
        const gu = h(`<button class="btn ghost">Show answers</button>`);
        gu.onclick = () => { state.done = true; state.won = false; draw(); };
        btns.append(gu);
      }
    }
    app.append(btns);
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
    return `Football Brain · Line-Up #${day}\n${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}\n${sq} ${solved()}/11\n${SITE_URL}`;
  }

  function draw() {
    app.innerHTML = "";
    app.append(modeSwitch("lineup", mode));
    const year = LU.date.slice(0, 4);
    app.append(h(`<div class="qbox"><div class="tag">Line-Up · ${esc(LU.comp)}</div><h1>${esc(LU.team)}</h1><div class="muted small">vs ${esc(LU.opponent)} · ${esc(LU.date)}${state.done ? " · " + esc(LU.score) : ""}</div></div>`));
    app.append(h(`<div class="row"><b>${solved()}/11 solved</b><span class="muted small">Tap a player · ${LINEUP_TRIES} tries each</span></div>`));
    const pitch = h(`<div class="pitch"></div>`);
    LU.xi.forEach((p, i) => {
      const st = state.status[i];
      const label = st === "open" ? `<span class="blanks">${answers[i].length} letters</span>` : esc(p.name);
      const b = h(`<button class="pl ${st}" style="left:${p.xy[0]}%;bottom:${p.xy[1]}%"><span class="shirt">${p.num ?? ""}<span class="flag">${flagOf(p.country)}</span></span><span class="nm">${label}</span></button>`);
      b.onclick = () => openPlayer(i);
      pitch.append(b);
    });
    app.append(pitch);
    if (state.done) {
      app.append(h(`<div class="result ${state.won ? "win" : "loss"}"><div class="big">${solved()}/11</div><div class="muted">${solved() === 11 ? "Full line-up! Legend. 🏆" : state.won ? "Great memory!" : `Solve ${LINEUP_PASS}+ to keep your streak.`}</div><div class="small muted" style="margin-top:6px">${esc(LU.score)}</div></div>`));
    }
    const btns = h(`<div class="btns"></div>`);
    if (state.done) {
      const sb = h(`<button class="btn primary">Share result</button>`);
      sb.onclick = () => share(shareText());
      btns.append(sb);
    }
    if (mode === "practice") {
      const nb = h(`<button class="btn">New line-up</button>`);
      nb.onclick = () => { renderLineup.practiceIdx = null; renderLineup.practiceState = null; renderLineup("practice"); };
      btns.append(nb);
    }
    app.append(btns);
    app.append(footer());
  }

  function openPlayer(i) {
    const p = LU.xi[i];
    const ans = answers[i];
    const tries = state.tries[i];
    let cur = "";
    const modal = $("#modal");
    const tile = Math.max(18, Math.min(40, Math.floor((Math.min(window.innerWidth, 560) - 36) / ans.length) - 4));

    function keyColors() {
      const k = {};
      const rank = { x: 1, y: 2, g: 3 };
      for (const t of tries) {
        scoreWord(t, ans).forEach((c, j) => {
          const ch = t[j];
          if (!k[ch] || rank[c] > rank[k[ch]]) k[ch] = c;
        });
      }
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
        rows.push(`<div class="wr">${cells}</div>`);
      }
      const kc = keyColors();
      const krow = (letters) => [...letters].map((c) => `<button data-k="${c}" class="${kc[c] || ""}">${c}</button>`).join("");
      const done = st !== "open";
      modal.innerHTML = `<div class="sheet" role="dialog" aria-label="Guess the player">
        <button class="close" aria-label="Close">✕</button>
        <div class="tag" style="color:var(--accent);font-size:12px;letter-spacing:.8px;text-transform:uppercase">Shirt ${p.num ?? "?"} · ${esc(p.pos)}</div>
        <h2>${flagOf(p.country)} ${esc(countryName(p.country))}</h2>
        <div class="muted small">Surname, ${ans.length} letters${p.name.trim().includes(" ") ? "" : " (known by one name)"}</div>
        <div class="board" style="--tile:${tile}px">${rows.join("")}</div>
        ${done ? `<div class="result ${st === "solved" ? "win" : "loss"}"><div class="big">${esc(p.name)}</div><div class="muted small">${esc(p.full)}</div></div>` : `
        <div class="kb">
          <div class="kr">${krow("QWERTYUIOP")}</div>
          <div class="kr">${krow("ASDFGHJKL")}</div>
          <div class="kr"><button class="wide" data-k="ENTER">Enter</button>${krow("ZXCVBNM")}<button class="wide" data-k="BACK">⌫</button></div>
        </div>
        <div class="btns" style="justify-content:center"><button class="btn ghost" data-k="GIVEUP">Reveal player</button></div>`}
      </div>`;
    }

    function press(k) {
      if (state.status[i] !== "open") return;
      if (k === "BACK") cur = cur.slice(0, -1);
      else if (k === "ENTER") {
        if (cur.length !== ans.length) {
          $(".board .wr:nth-child(" + (tries.length + 1) + ")", modal)?.classList.add("shake");
          toast(`Need ${ans.length} letters`);
          return;
        }
        tries.push(cur);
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
  // Team-mates: overlapping seasons at the same club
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
function heat(rank, n) {
  if (rank === 1) return ["#f2c14e", "🏆"];
  if (rank <= 10) return ["#e2574c", "🔥"];
  if (rank <= 50) return ["#f08a3c", "♨️"];
  if (rank <= 250) return ["#e3c23b", "🌤️"];
  if (rank <= 1000) return ["#4aa3df", "💧"];
  return ["#5b7fb8", "❄️"];
}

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

  function hintList() {
    const out = [];
    out.push(`${flagOf(secret.nat)} ${countryName(secret.nat)}`);
    out.push({ GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" }[secret.pos] + (secret.p2 ? ` (${secret.p2})` : ""));
    const longest = secret.cl.slice().sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[0];
    out.push(longest ? `Played for ${S.clubs[longest[0]]}` : `Born in ${secret.by}`);
    return out;
  }

  function guess(p) {
    if (state.done) return;
    if (state.guesses.includes(p.id)) { toast("Already guessed"); return; }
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
    const trail = state.guesses.map((id) => heat(r.get(id), N)[1]).join("");
    const head = state.won
      ? `Found in ${state.guesses.length} guess${state.guesses.length === 1 ? "" : "es"}${state.hints ? ` with ${state.hints} hint${state.hints > 1 ? "s" : ""}` : ""}`
      : `Gave up after ${state.guesses.length} guesses`;
    return `Football Brain · Hot & Cold #${day}\n${head}\n${trail.slice(-40)}\n${SITE_URL}`;
  }

  function draw() {
    const r = ranking(secretId);
    app.innerHTML = "";
    app.append(modeSwitch("hotcold", mode));
    app.append(h(`<div class="qbox"><div class="tag">Hot &amp; Cold</div><h1>Who is the secret player?</h1><div class="muted small">Guess any player. Your rank shows how close you are: #1 is the answer. Team-mates, the same nation, position, age and clubs make you hotter.</div></div>`));
    if (state.done) {
      app.append(h(`<div class="result ${state.won ? "win" : "loss"}"><div class="big">${flagOf(secret.nat)} ${esc(secret.n)}</div><div class="muted">${state.won ? `Found in ${state.guesses.length} guess${state.guesses.length === 1 ? "" : "es"}! 🏆` : "Better luck tomorrow."}</div></div>`));
    } else {
      app.append(searchBox({ placeholder: "Guess a player…", onPick: guess }));
    }
    const hl = hintList();
    if (state.hints || state.done) {
      const shown = state.done ? hl : hl.slice(0, state.hints);
      app.append(h(`<div class="hints">${shown.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>`));
    }
    const btns = h(`<div class="btns"></div>`);
    if (!state.done) {
      if (state.hints < hl.length) {
        const hb = h(`<button class="btn">Hint (${hl.length - state.hints} left)</button>`);
        hb.onclick = () => { state.hints++; save(); draw(); };
        btns.append(hb);
      }
      if (state.guesses.length >= 3) {
        const gb = h(`<button class="btn ghost">Give up</button>`);
        gb.onclick = () => {
          if (!confirm("Reveal the secret player?")) return;
          state.done = true;
          state.won = false;
          if (mode === "daily") store.record("hotcold", day, false);
          save();
          draw();
        };
        btns.append(gb);
      }
    } else {
      const sb = h(`<button class="btn primary">Share result</button>`);
      sb.onclick = () => share(shareText());
      btns.append(sb);
    }
    if (mode === "practice") {
      const nb = h(`<button class="btn">New player</button>`);
      nb.onclick = () => { renderHotCold.practiceId = null; renderHotCold.practiceState = null; renderHotCold("practice"); };
      btns.append(nb);
    }
    app.append(btns);

    if (state.guesses.length) {
      const sorted = state.guesses.slice().sort((a, b) => r.get(a) - r.get(b));
      const list = h(`<div class="guesses"></div>`);
      const last = latest ?? state.guesses[state.guesses.length - 1];
      if (!state.done && last != null) {
        const p = S.byId.get(last);
        const rk = r.get(last);
        const [col, ic] = heat(rk, N);
        const w = Math.max(4, 100 * (1 - Math.log(rk) / Math.log(N)));
        app.append(h(`<div class="small muted" style="margin-top:12px">Last guess</div>`));
        app.append(h(`<div class="guesses"><div class="gr latest"><span class="bar" style="width:${w}%;background:${col}"></span><span>${ic}</span><span>${esc(p.n)}</span><span class="rank">#${rk}</span></div></div>`));
        app.append(h(`<div class="small muted" style="margin-top:12px">All guesses, closest first (${state.guesses.length})</div>`));
      }
      for (const id of sorted) {
        const p = S.byId.get(id);
        const rk = r.get(id);
        const [col, ic] = heat(rk, N);
        const w = Math.max(4, 100 * (1 - Math.log(rk) / Math.log(N)));
        list.append(h(`<div class="gr"><span class="bar" style="width:${w}%;background:${col}"></span><span>${ic}</span><span>${flagOf(p.nat)} ${esc(p.n)}</span><span class="rank">#${rk}</span></div>`));
      }
      app.append(list);
    }
    app.append(footer());
  }
  draw();
}

/* ================= STATS ================= */
function renderStats() {
  app.innerHTML = `<h1>Your stats</h1><p class="muted small">Daily puzzles only. Saved on this device.</p>`;
  const games = [["top10", "🔟 Top 10"], ["lineup", "📋 Line-Up"], ["hotcold", "🔥 Hot & Cold"]];
  for (const [g, label] of games) {
    const st = store.stat(g);
    const pct = st.played ? Math.round((100 * st.wins) / st.played) : 0;
    const today = dayNumber();
    const streak = st.lastWin === today || st.lastWin === today - 1 ? st.streak : 0;
    app.append(h(`<div><h2>${label}</h2><div class="stats"><div><b>${st.played}</b><span>Played</span></div><div><b>${pct}%</b><span>Win rate</span></div><div><b>${streak}</b><span>Streak</span></div><div><b>${st.best}</b><span>Best</span></div></div></div>`));
  }
  app.append(h(`<p class="muted small">A win means: all 10 found in Top 10, ${LINEUP_PASS}+ players in Line-Up, or finding the player in Hot &amp; Cold.</p>`));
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
