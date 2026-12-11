/* Football Legacy games. Each registers itself in GAMES. */
"use strict";

/* ================= TOP 10 ================= */
/** Top 10 and Club Legends share one engine: name the ten players on a list. */
function listGame(ID, cfg) {
  return {
  title: cfg.title, color: cfg.color, desc: cfg.desc, icon: cfg.icon, howto: cfg.howto,
  status: (day) => statusPill(ID, day, (st) => `${st.found.length}/10`),
  render(mode) {
    const day = dayNumber();
    const week = weekNumber();
    const SRC = cfg.src();
    const lists = SRC.lists;
    const fresh = () => ({ found: [], wrong: [], lives: TOP10_LIVES, done: false, won: false });
    const KEY = mode === "weekly" ? "weekly" : ID;
    const SLOT = mode === "weekly" ? week : day;
    let idx, state, P;
    if (mode === "weekly") {
      const hard = shuffleSeeded(lists.map((l, i) => [l, i]).filter(([l]) => l.d === 3).map(([, i]) => i), 19);
      idx = hard[(week - 1) % hard.length];
      state = store.daily("weekly", week) || fresh();
    } else if (mode === "daily") {
      // Themed weeks: today's list comes from this week's theme when one matches.
      idx = dailyRef(ID, day);
      state = store.daily(ID, day) || fresh();
    } else {
      P = practice(ID, (d) => {
        const ok = lists.map((l, i) => [l, i]).filter(([l]) => (d === 1 ? (l.d ?? 1) === 1 : d === 2 ? (l.d ?? 1) <= 2 : true));
        return ok[rand(ok.length)][1];
      });
      idx = +P.key;
      state = P.state || (P.state = fresh());
    }
    const L = lists[idx] || lists[0];
    const answerIds = new Set(L.answers.map((a) => a.id));
    const pts = () => state.found.length * 10;
    const save = () => { if (mode === "daily" || mode === "weekly") store.setDaily(KEY, SLOT, state); else liveProgress(ID, pts()); };
    let freshId = null;

    function end() {
      if (state.found.length === 10) award(ID === "legends" ? "legend_hunter" : "perfect10");
      if (mode === "daily") finishDaily(ID, day, state.won, pts(), { found: state.found.length });
      else if (mode === "weekly") finishWeekly(state.won, pts());
      else finishPractice(ID, pts());
    }
    function guess(p) {
      if (state.done) return;
      if (state.found.includes(p.id) || state.wrong.includes(p.id)) { toast("You've already tried " + p.n); return; }
      if (answerIds.has(p.id)) {
        state.found.push(p.id);
        freshId = p.id;
        toast(`${p.n} is number ${L.answers.find((x) => x.id === p.id).rank}`, "good");
        if (state.found.length === L.answers.length) { state.done = true; state.won = true; }
      } else {
        state.wrong.push(p.id);
        state.lives--;
        toast(`${state.lives === 2 ? "Yellow card" : state.lives === 1 ? "Second yellow" : "Red card"}: ${p.n} isn't in the top 10`, "bad");
        if (state.lives <= 0) { state.done = true; state.won = false; }
      }
      save();
      if (state.done) end();
      draw();
    }
    function card() {
      const n = state.found.length;
      const squares = L.answers.map((a) => (state.found.includes(a.id) ? "g" : "x")).concat(state.wrong.map((_, i) => (i === 2 ? "r" : "y")));
      const cards = state.wrong.map((_, i) => (i === 2 ? "🟥" : "🟨")).join("");
      return { title: L.title, score: `${n}/10`, scoreText: `${n}/10`, squares, cols: 10, sub: n === 10 ? "Perfect ten" : state.wrong.length === 3 ? "Sent off" : "",
        text: `Football Legacy, ${cfg.title}${mode === "daily" ? `, matchday ${day}` : ""}\n${L.title}\n${"🟩".repeat(n)}${"⬜".repeat(10 - n)} ${n}/10 ${cards}\n${SITE_URL}` };
    }
    function draw() {
      if (mode === "weekly") { app.innerHTML = ""; app.append(question("Weekly challenge", "var(--g-weekly)", L.title, `${L.sub}. One hard list all week, with its own leaderboard. Win it for 30 coins.`, "weekly")); }
      else { gameTop(ID, mode); app.append(question(cfg.title, cfg.color, L.title, L.sub, mode)); }
      const used = TOP10_LIVES - Math.max(state.lives, 0);
      const cards = [0, 1, 2].map((i) => `<span class="card-ico ${i < used ? (i === 2 ? "r" : "y") : ""}"></span>`).join("");
      const bookText = ["No bookings", "Booked", "On a yellow", "Sent off"][used];
      app.append(h(`<div class="statusbar"><div class="count">${state.found.length}<span>/10 found</span></div><div class="bookings">${bookText}<span class="cards">${cards}</span></div></div>`));
      if (state.done) {
        const n = state.found.length;
        app.append(n === 10 ? finalBanner(true, n, 10, "Perfect ten", "You named the whole list.") : finalBanner(false, n, 10, state.lives <= 0 ? "Sent off" : "Gave up", `You found ${n}. Tap any name to see the player.`));
        app.append(resultActions(mode === "weekly" ? "weekly" : ID, mode, card(), idx));
      } else {
        app.append(searchBox({ placeholder: "Type a player's name", onPick: guess }));
        const hint = h(`<div class="actions" style="margin:-4px 0 14px"></div>`);
        hint.append(coinButton("Reveal an answer", 25, () => {
          const a = L.answers.find((x) => !state.found.includes(x.id));
          if (!a) return;
          state.found.push(a.id);
          freshId = a.id;
          if (state.found.length === L.answers.length) { state.done = true; state.won = true; }
          save();
          if (state.done) end();
          draw();
        }));
        hint.append(button("Give up", I.flag, "quiet", () => ask("Give up and see the full list?", "Give up").then((ok) => {
          if (!ok || state.done) return;
          state.done = true;
          state.won = false;
          save();
          end();
          draw();
        })));
        app.append(hint);
      }
      const ol = h(`<ol class="table"></ol>`);
      for (const a of L.answers) {
        const p = S.byId.get(a.id);
        const got = state.found.includes(a.id);
        const show = got || state.done;
        ol.append(h(`<li class="${got ? "found" : state.done ? "missed" : ""}${a.id === freshId ? " fresh" : ""}" ${show && p ? `data-prof="${p.id}" role="button" tabindex="0"` : ""}><span class="pos">${a.rank}</span>
          <span class="who">${show ? `<span>${flagOf(p && p.nat)}</span><span>${esc(p ? p.n : "?")}</span>` : `<span class="empty"></span>`}</span>
          <span class="val">${show && a.value != null ? esc(a.value) : ""}</span></li>`));
      }
      app.append(ol);
      if (L.answers.some((a) => a.value != null)) app.append(h(`<p class="note">Numbers are ${esc(L.unit)}.${state.found.length ? " Tap a name to see the player." : ""}</p>`));
      if (state.wrong.length) app.append(h(`<div class="wrong">${state.wrong.map((id) => `<span data-prof="${id}">${esc((S.byId.get(id) || {}).n)}</span>`).join("")}</div>`));
      if (mode === "practice") {
        const act = h(`<div class="actions"></div>`);
        act.append(button("Next list", I.shuffle, "", () => nextPractice(ID)));
        app.append(act);
      }
      app.append(footer());
    }
    draw();
  },
};
}
GAMES.top10 = listGame("top10", {
  title: "Top 10", color: "var(--g-top10)", desc: "Name everyone in a top 10. Three wrong answers and you're sent off.",
  icon: '<span class="t10">10</span>', themed: true, src: () => S.top10,
  howto: ["A football list appears, like the top scorers of a season. Name the ten players on it.", "Type a name and pick the player. Right answers drop into their place in the table.",
    "A wrong answer is a yellow card. The third card is a red, and you're sent off.", "Stuck? Spend 25 coins to reveal an answer."],
});
GAMES.legends = listGame("legends", {
  title: "Club Legends", color: "var(--g-legends)", desc: "One club, one list: its top 10 for goals or appearances.",
  icon: I.crest, src: () => S.legends,
  howto: ["Each day picks one big club and one record, like Arsenal's most Premier League goals. Name the ten players on the list.",
    "Lists count from the season shown under the title, when our data for that league is complete.",
    "Three wrong answers and you're sent off. Spend 25 coins to reveal an answer."],
});

/* ================= LINE-UP ================= */
const SUFFIXES = new Set(["junior", "jr", "filho", "neto", "sobrinho"]);
function answerOf(name) {
  let t = fold(name).replace(/[^a-z\s\-']/g, "").split(/\s+/).filter(Boolean);
  if (t.length > 1 && SUFFIXES.has(t[t.length - 1])) t = t.slice(0, 1);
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
    if (res[i] !== "g" && left[guess[i]]) { res[i] = "y"; left[guess[i]]--; }
  }
  return res;
}
function shirt(num, country, label) {
  const txt = num ?? label ?? "";
  return `<span class="shirt">${SHIRT}<span class="no ${num == null ? "pos-only" : ""}">${esc(txt)}</span>${country ? `<span class="fl">${flagOf(country)}</span>` : ""}</span>`;
}
const POS_SHORT = { Goalkeeper: "GK", Defender: "DF", Midfielder: "MF", Forward: "FW" };

GAMES.lineup = {
  title: "Line-Up", color: "var(--g-lineup)", icon: I.shirtIcon,
  desc: "Rebuild a famous starting XI, guessing each surname letter by letter.",
  howto: ["You see the starting XI of a famous match: shirt numbers, flags and positions.", "Tap a shirt and guess the surname, Wordle-style: green is the right letter in the right spot, yellow is in the name.",
    "You get 6 tries per player. Name 8 or more of the 11 to win.", "Spend 10 coins to reveal a letter when you're stuck."],
  status: (day) => statusPill("lineup", day, (st) => `${st.status.filter((x) => x === "solved").length}/11`),
  render(mode) {
    const day = dayNumber();
    const all = S.lineups.lineups;
    const fresh = () => ({ tries: Array.from({ length: 11 }, () => []), status: Array(11).fill("open"), done: false, won: false });
    let idx, state;
    if (mode === "daily") {
      idx = dailyRef("lineup", day);
      state = store.daily("lineup", day) || fresh();
    } else {
      const P = practice("lineup", (d) => {
        const ok = all.map((l, i) => [l, i]).filter(([l]) => (d === 1 ? l.d === 1 : d === 2 ? l.d <= 2 : true));
        return ok[rand(ok.length)][1];
      });
      idx = +P.key;
      state = P.state || (P.state = fresh());
    }
    const LU = all[idx] || all[0];
    const answers = LU.xi.map((p) => answerOf(p.name));
    const solved = () => state.status.filter((s) => s === "solved").length;
    const pts = () => solved() * 9 + (solved() === 11 ? 1 : 0);
    const save = () => { if (mode === "daily") store.setDaily("lineup", day, state); else liveProgress("lineup", pts()); };
    state.hints = state.hints || {};

    function checkDone() {
      if (!state.status.every((s) => s !== "open")) return;
      state.done = true;
      state.won = solved() >= LINEUP_PASS;
      if (solved() === 11) award("full_xi");
      if (mode === "daily") finishDaily("lineup", day, state.won, pts());
      else finishPractice("lineup", pts());
    }
    function card() {
      const squares = state.status.map((s, i) => (s === "solved" ? (state.tries[i].length === 1 ? "s" : "g") : "r"));
      const sq = state.status.map((s, i) => (s === "solved" ? (state.tries[i].length === 1 ? "⭐" : "🟩") : "🟥")).join("");
      return { title: `${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}`, score: `${solved()}/11`, scoreText: `${solved()}/11`, squares, cols: 11, sub: LU.score,
        text: `Football Legacy, Line-Up${mode === "daily" ? `, matchday ${day}` : ""}\n${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}\n${sq} ${solved()}/11\n${SITE_URL}` };
    }
    function draw() {
      gameTop("lineup", mode);
      app.append(question("Line-Up", "var(--g-lineup)", LU.team, `${LU.comp} against ${LU.opponent}, ${longDate(LU.date)}`, mode));
      app.append(h(`<div class="statusbar"><div class="count">${solved()}<span>/11 named</span></div><div class="bookings">Tap a shirt to guess</div></div>`));
      if (state.done) {
        const n = solved();
        app.append(n === 11 ? finalBanner(true, n, 11, "Full line-up", `Final score: ${LU.score}.`)
          : finalBanner(state.won, n, 11, state.won ? "Great memory" : "Not this time", `${state.won ? "" : `Name ${LINEUP_PASS} or more to win. `}Final score: ${LU.score}.`));
        app.append(resultActions("lineup", mode, card(), idx));
      }
      const pitch = h(`<div class="pitch">${PITCH_LINES}</div>`);
      LU.xi.forEach((p, i) => {
        const st = state.status[i];
        const label = st === "open" ? `<span class="nm len">${answers[i].length} letters</span>` : `<span class="nm" title="${esc(p.name)}">${esc(shortName(p.name))}</span>`;
        const b = h(`<button class="pl ${st}" style="left:${p.xy[0]}%;bottom:${p.xy[1]}%" aria-label="${p.num != null ? "Shirt " + p.num : esc(p.pos)}">${shirt(p.num, p.country, POS_SHORT[p.pos])}${label}</button>`);
        b.onclick = () => openPlayer(i);
        pitch.append(b);
      });
      app.append(pitch);
      if (LU.src === "hand") app.append(h(`<p class="note">Players are placed by role (goalkeeper, defenders, midfielders, forwards), not exact positions.</p>`));
      const act = h(`<div class="actions"></div>`);
      if (!state.done) act.append(button("Give up", I.flag, "quiet", () => ask("Give up and reveal the whole line-up?", "Give up").then((ok) => {
        if (!ok || state.done) return;
        state.status = state.status.map((x) => (x === "open" ? "failed" : x));
        save();
        checkDone();
        draw();
      })));
      if (mode === "practice") act.append(button("Next line-up", I.shuffle, "", () => nextPractice("lineup")));
      if (act.children.length) app.append(act);
      app.append(footer());
    }
    function openPlayer(i) {
      const p = LU.xi[i];
      const ans = answers[i];
      const tries = state.tries[i];
      let cur = "", revealRow = -1, typed = false;
      const modal = $("#modal");
      const tile = Math.max(18, Math.min(44, Math.floor((Math.min(window.innerWidth, 560) - 32) / ans.length) - 5));
      function keyColors() {
        const k = {}, rank = { x: 1, y: 2, g: 3 };
        for (const t of tries) scoreWord(t, ans).forEach((c, j) => { if (!k[t[j]] || rank[c] > rank[k[t[j]]]) k[t[j]] = c; });
        return k;
      }
      function paint() {
        const st = state.status[i];
        const rows = [];
        for (let r = 0; r < LINEUP_TRIES; r++) {
          let cells = "";
          if (r < tries.length) { const sc = scoreWord(tries[r], ans); for (let j = 0; j < ans.length; j++) cells += `<div class="tile ${sc[j]}">${tries[r][j]}</div>`; }
          else if (r === tries.length && st === "open") for (let j = 0; j < ans.length; j++) cells += `<div class="tile ${cur[j] ? "f" : ""}${typed && j === cur.length - 1 ? " pop" : ""}">${cur[j] || ""}</div>`;
          else for (let j = 0; j < ans.length; j++) cells += `<div class="tile"></div>`;
          rows.push(`<div class="wr${r === revealRow ? " reveal" : ""}">${cells}</div>`);
        }
        const kc = keyColors();
        const krow = (letters) => [...letters].map((c) => `<button data-k="${c}" class="${kc[c] || ""}">${c}</button>`).join("");
        const one = !p.name.trim().includes(" ");
        const body = `<div class="grab"></div>
          <div class="head">${shirt(p.num, "", POS_SHORT[p.pos])}<div><h2>${flagOf(p.country)} ${esc(countryName(p.country))}</h2><p>${esc(p.pos)}. ${one ? "Known by one name" : "Surname"}, ${ans.length} letters.</p></div>
            <button class="close" aria-label="Close">${I.close}</button></div>
          <div class="board" style="--tile:${tile}px">${rows.join("")}</div>
          ${st === "open" && (state.hints[i] || []).length ? `<div class="hintline">${(state.hints[i] || []).map((k) => `Letter ${k + 1} is ${ans[k]}`).join(" · ")}</div>` : ""}
          ${st !== "open" ? `<div class="reveal-name ${st}"><b>${esc(p.name)}</b><span>${st === "solved" ? `Named in ${plural(tries.length, "try", "tries")}` : esc(p.full)}</span></div>` : `
          <div class="legend"><span><i style="background:var(--pitch)"></i>Right spot</span><span><i style="background:var(--yellow)"></i>In the name</span><span><i style="background:#7d8d83"></i>Not in it</span></div>
          <div class="kb"><div class="kr">${krow("QWERTYUIOP")}</div><div class="kr">${krow("ASDFGHJKL")}</div>
            <div class="kr"><button class="wide" data-k="ENTER">Enter</button>${krow("ZXCVBNM")}<button class="wide" data-k="BACK" aria-label="Delete">${I.bksp}</button></div></div>
          <div class="actions" style="justify-content:center"><button class="btn coin" data-k="HINT"><i></i><span>Reveal a letter (10)</span></button><button class="btn quiet" data-k="GIVEUP">${I.flag}<span>Reveal this player</span></button></div>`}`;
        // Update the open sheet in place: re-creating it on every key replayed its slide-in animation.
        const open = $(".sheet", modal);
        if (open) open.innerHTML = body;
        else modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${body}</div>`;
      }
      function press(k) {
        if (state.status[i] !== "open") return;
        revealRow = -1;
        typed = /^[A-Z]$/.test(k);
        if (k === "BACK") cur = cur.slice(0, -1);
        else if (k === "ENTER") {
          if (cur.length !== ans.length) { $(`.board .wr:nth-child(${tries.length + 1})`, modal)?.classList.add("shake"); toast(`The name has ${ans.length} letters`); return; }
          tries.push(cur);
          revealRow = tries.length - 1;
          cur = "";
          if (tries[tries.length - 1] === ans) state.status[i] = "solved";
          else if (tries.length >= LINEUP_TRIES) state.status[i] = "failed";
          save();
          checkDone();
        } else if (k === "GIVEUP") { state.status[i] = "failed"; save(); checkDone(); }
        else if (k === "HINT") {
          const known = new Set(state.hints[i] || []);
          const free = [...ans].map((_, j) => j).filter((j) => !known.has(j));
          if (free.length <= 1) { toast("Only one letter left to find"); return; }
          if (!spendCoins(10)) return;
          const pickJ = free[Math.floor(Math.random() * free.length)];
          state.hints[i] = [...known, pickJ].sort((a, b) => a - b);
          save();
        }
        else if (/^[A-Z]$/.test(k) && cur.length < ans.length) cur += k;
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
        modal.hidden = true; modal.innerHTML = "";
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
      modal.innerHTML = "";
      modal.hidden = false;
      paint();
    }
    draw();
  },
};

/* ================= HOT & COLD ================= */
const rankCache = new Map();
function similarity(a, b) {
  if (a.id === b.id) return 1e9;
  let s = 0, overlap = 0;
  const shared = new Set();
  for (const [ca, fa, ta] of a.cl) for (const [cb, fb, tb] of b.cl) {
    if (ca !== cb) continue;
    shared.add(ca);
    const o = Math.min(ta, tb) - Math.max(fa, fb) + 1;
    if (o > 0) overlap += o;
  }
  if (overlap > 0) s += 30 + Math.min(overlap, 10) * 4;
  s += Math.min(shared.size, 3) * 10;
  if (a.nat && a.nat === b.nat) s += 18;
  if (a.pos === b.pos) s += 8;
  if (a.p2 && a.p2 === b.p2) s += 5;
  if (a.by && b.by) s += Math.max(0, 10 - 2 * Math.abs(a.by - b.by));
  s += Math.min(a.lg.filter((x) => b.lg.includes(x)).length, 3) * 3;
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
const HEAT = [[1, "#1f7a45", "✅", "g"], [10, "#d3263a", "🔥", "r"], [50, "#e8731f", "🟧", "#e8731f"], [250, "#d9a20f", "🟨", "y"], [1000, "#4c97c9", "🟦", "#4c97c9"], [Infinity, "#5d7aa8", "🧊", "#5d7aa8"]];
const heat = (rank) => HEAT.find((x) => rank <= x[0]);

GAMES.hotcold = {
  title: "Hot & Cold", color: "var(--g-hot)", icon: I.thermo, desc: "Find the secret player. Each guess shows how close you are.",
  howto: ["There's a secret player. Guess anyone from the database.", "Each guess gets a rank: #1 is the answer, #2 is the closest player to it, and so on.",
    "Team-mates, shared clubs, the same nationality, position and age bring you closer.", "Three free clues. After that, extra clues cost 15 coins."],
  status: (day) => statusPill("hotcold", day, (st) => (st.won ? `${st.guesses.length}` : "–")),
  render(mode) {
    const day = dayNumber();
    const fresh = () => ({ guesses: [], hints: 0, done: false, won: false });
    let secretId, state;
    if (mode === "daily") { secretId = dailySecret("hotcold", 7); state = store.daily("hotcold", day) || fresh(); }
    else {
      const P = practice("hotcold", (d) => { const pool = secretPool(d); return pool[rand(pool.length)]; });
      secretId = +P.key;
      state = P.state || (P.state = fresh());
    }
    const secret = S.byId.get(secretId);
    const N = S.players.length;
    const pts = () => (state.won ? Math.max(10, 100 - (state.guesses.length - 1) * 3 - state.hints * 10) : 0);
    const save = () => { if (mode === "daily") store.setDaily("hotcold", day, state); else liveProgress("hotcold", pts()); };
    let latest = null;
    function clues() {
      const longest = secret.cl.slice().sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[0];
      return [`${flagOf(secret.nat)} ${countryName(secret.nat)}`,
        { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" }[secret.pos] + (secret.p2 ? ` (${secret.p2})` : ""),
        longest ? `Played for ${clubName(longest[0])}` : `Born in ${secret.by}`,
        `Born in ${secret.by}`,
        secret.cl.length > 1 ? `Also played for ${clubName(secret.cl.slice().sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[1][0])}` : `${secret.g5} big-five league goals`];
    }
    function end(won) {
      state.done = true;
      state.won = won;
      if (won && state.guesses.length <= 5) award("hot_shot");
      save();
      if (mode === "daily") finishDaily("hotcold", day, won, pts());
      else finishPractice("hotcold", pts());
    }
    function guess(p) {
      if (state.done) return;
      if (state.guesses.includes(p.id)) { toast("You've already tried " + p.n); return; }
      state.guesses.push(p.id);
      latest = p.id;
      save();
      if (p.id === secretId) end(true);
      draw();
    }
    function card() {
      const r = ranking(secretId);
      const trail = state.guesses.map((id) => heat(r.get(id))[2]).join("");
      const head = state.won ? `Found in ${plural(state.guesses.length, "guess", "guesses")}${state.hints ? `, ${plural(state.hints, "clue")}` : ""}` : `Gave up after ${plural(state.guesses.length, "guess", "guesses")}`;
      return { title: state.won ? `Found ${secret.n}` : "The secret player got away", score: state.won ? `${state.guesses.length}` : "?", scoreText: state.won ? `${state.guesses.length} guesses` : "no find",
        squares: state.guesses.slice(-33).map((id) => heat(r.get(id))[3]), cols: 11, sub: head,
        text: `Football Legacy, Hot & Cold${mode === "daily" ? `, matchday ${day}` : ""}\n${head}\n${[...trail].slice(-30).join("")}\n${SITE_URL}` };
    }
    function row(id, r, cls = "") {
      const p = S.byId.get(id);
      const rk = r.get(id);
      const w = Math.max(3, 100 * (1 - Math.log(rk) / Math.log(N)));
      return `<div class="gr ${cls}" style="--heat:${heat(rk)[1]}" data-prof="${id}" role="button" tabindex="0"><span class="fill" style="width:${w}%"></span>
        <span class="nm"><span>${flagOf(p.nat)}</span><span>${esc(p.n)}</span></span><span class="rk">${rk === 1 ? "Found" : "#" + rk.toLocaleString("en-GB")}</span></div>`;
    }
    function draw() {
      const r = ranking(secretId);
      gameTop("hotcold", mode);
      app.append(question("Hot & Cold", "var(--g-hot)", "Who is the secret player?",
        `Guess anyone. Each guess is ranked against all ${N.toLocaleString("en-GB")} players: #1 is the answer. Team-mates, shared clubs, nationality, position and age bring you closer.`, mode));
      app.append(h(`<div><div class="scale">${HEAT.slice().reverse().map((x) => `<i style="background:${x[1]}"></i>`).join("")}</div><div class="scale-labels"><span>Cold</span><span>Warm</span><span>Hot</span></div></div>`));
      if (state.done) {
        app.append(state.won ? finalBanner(true, state.guesses.length, null, secret.n, `Found in ${plural(state.guesses.length, "guess", "guesses")}.`, secretId)
          : finalBanner(false, "?", null, secret.n, "That was the secret player.", secretId));
        app.append(resultActions("hotcold", mode, card(), secretId));
      } else app.append(searchBox({ placeholder: "Guess a player", onPick: guess }));
      const cl = clues();
      if (state.hints || state.done) app.append(h(`<div class="clues">${(state.done ? cl : cl.slice(0, state.hints)).map((x) => `<span class="clue">${esc(x)}</span>`).join("")}</div>`));
      const act = h(`<div class="actions" style="margin-top:0"></div>`);
      if (!state.done) {
        if (state.hints < 3) act.append(button(`Get a clue (${3 - state.hints} free)`, I.bulb, "", () => { state.hints++; save(); draw(); }));
        else if (state.hints < cl.length) act.append(coinButton("Extra clue", 15, () => { state.hints++; save(); draw(); }));
        act.append(button("Give up", I.flag, "quiet", () => { ask("Reveal the secret player?", "Give up").then((ok) => { if (ok) { end(false); draw(); } }) }));
      }
      if (mode === "practice") act.append(button("Next player", I.shuffle, "", () => nextPractice("hotcold")));
      app.append(act);
      if (state.guesses.length) {
        if (!state.done) {
          const last = latest ?? state.guesses[state.guesses.length - 1];
          app.append(h(`<div class="label">Your last guess</div>`));
          app.append(h(`<div class="thermo">${row(last, r, "latest")}</div>`));
        }
        app.append(h(`<div class="label">All guesses, closest first</div>`));
        app.append(h(`<div class="thermo">${state.guesses.slice().sort((a, b) => r.get(a) - r.get(b)).map((id) => row(id, r)).join("")}</div>`));
      }
      app.append(footer());
    }
    draw();
  },
};

/* ================= CAREER PATH ================= */
const CAREER_TRIES = 6;
function careerPool(level) {
  if (!S.extraLoaded) return secretPool(level);
  return secretPool(level).filter((id) => { const p = S.byId.get(id); return p.car && p.car.length >= 3; });
}
GAMES.career = {
  title: "Career Path", color: "var(--g-career)", icon: I.path, desc: "Guess the player from his clubs. Each miss reveals the next move.",
  howto: ["You see the first club of a player's senior career and the year he joined.", "Guess who it is. Every miss reveals his next club.", "You have 6 guesses. The fewer clubs you need, the more points you score."],
  status: (day) => statusPill("career", day, (st) => (st.won ? `${st.guesses.length}/${CAREER_TRIES}` : "–")),
  render(mode) { withExtra(() => GAMES.career.play(mode)); },
  play(mode) {
    const day = dayNumber();
    const fresh = () => ({ guesses: [], shown: 1, done: false, won: false });
    let secretId, state;
    if (mode === "daily") {
      const pool = careerPool(2);
      secretId = dailyRef("career", day);
      state = store.daily("career", day) || fresh();
    } else {
      const P = practice("career", (d) => { const pool = careerPool(d); return pool[rand(pool.length)]; });
      secretId = +P.key;
      state = P.state || (P.state = fresh());
    }
    const secret = S.byId.get(secretId);
    const car = secret.car;
    const pts = () => (state.won ? Math.max(10, 100 - ((state.solvedAt ?? state.shown) - 1) * 15) : 0);
    const save = () => { if (mode === "daily") store.setDaily("career", day, state); else liveProgress("career", pts()); };
    function end(won) {
      state.done = true;
      state.won = won;
      state.solvedAt = state.shown;
      state.shown = car.length;
      if (won && state.guesses.length === 1) award("first_touch");
      save();
      if (mode === "daily") finishDaily("career", day, won, pts());
      else finishPractice("career", pts());
    }
    function guess(p) {
      if (state.done) return;
      if (state.guesses.includes(p.id)) { toast("You've already tried " + p.n); return; }
      state.guesses.push(p.id);
      if (p.id === secretId) { toast("That's him!", "good"); end(true); }
      else {
        toast(`Not ${p.n}`, "bad");
        state.shown = Math.min(car.length, state.shown + 1);
        if (state.guesses.length >= CAREER_TRIES) end(false);
        else save();
      }
      draw();
    }
    function card() {
      const sq = state.guesses.map((id) => (id === secretId ? "g" : "r"));
      return { title: state.won ? `${secret.n}: ${car.map((c) => c[0]).join(", ")}` : `The answer was ${secret.n}`, score: state.won ? `${state.guesses.length}/${CAREER_TRIES}` : "X", scoreText: state.won ? `${state.guesses.length}/${CAREER_TRIES}` : "X",
        squares: sq, cols: 6, sub: state.won ? `Solved with ${plural(state.solvedAt ?? state.shown, "club")} showing` : "Not this time",
        text: `Football Legacy, Career Path${mode === "daily" ? `, matchday ${day}` : ""}\n${sq.map((c) => (c === "g" ? "🟩" : "🟥")).join("")} ${state.won ? `${state.guesses.length}/${CAREER_TRIES}` : "X"}\n${SITE_URL}` };
    }
    function draw() {
      gameTop("career", mode);
      app.append(question("Career Path", "var(--g-career)", "Whose career is this?", `Senior clubs in order, with the year he joined. ${CAREER_TRIES} guesses; every miss reveals one more club.`, mode));
      if (state.done) {
        app.append(finalBanner(state.won, state.won ? state.guesses.length : "X", state.won ? CAREER_TRIES : null, secret.n, state.won ? `Solved with ${plural(state.solvedAt ?? state.shown, "club")} showing.` : "Here's his full path.", secretId));
        app.append(resultActions("career", mode, card(), secretId));
      }
      const ol = h(`<ol class="path"></ol>`);
      car.forEach((c, i) => {
        const vis = i < state.shown;
        ol.append(h(`<li class="${vis ? "on" : ""}"><span class="dot"></span><span class="yr">${vis ? c[1] ?? "" : ""}</span><span class="club">${vis ? esc(c[0]) + (c[2] ? ' <em>loan</em>' : "") : '<span class="empty"></span>'}</span></li>`));
      });
      app.append(ol);
      if (!state.done) {
        app.append(h(`<div class="statusbar"><div class="count">${CAREER_TRIES - state.guesses.length}<span> guesses left</span></div>${state.shown < car.length ? "" : '<div class="bookings">All clubs showing</div>'}</div>`));
        app.append(searchBox({ placeholder: "Who is it?", onPick: guess }));
        const act = h(`<div class="actions" style="margin-top:0"></div>`);
        if (state.shown < car.length) act.append(button("Show next club", I.bulb, "", () => { state.shown++; save(); draw(); }));
        act.append(button("Give up", I.flag, "quiet", () => { ask("Reveal the player?", "Give up").then((ok) => { if (ok) { end(false); draw(); } }) }));
        app.append(act);
      }
      if (state.guesses.filter((id) => id !== secretId).length) app.append(h(`<div class="wrong">${state.guesses.filter((id) => id !== secretId).map((id) => `<span data-prof="${id}">${esc(S.byId.get(id).n)}</span>`).join("")}</div>`));
      if (mode === "practice") { const a = h(`<div class="actions"></div>`); a.append(button("Next player", I.shuffle, "", () => nextPractice("career"))); app.append(a); }
      app.append(h(`<p class="note">Club names and years come from Transfermarkt transfer records. Youth and reserve teams are left out.</p>`));
      app.append(footer());
    }
    draw();
  },
};

/* ================= GRID ================= */
function critLabel(c) { return c[0] === "c" ? clubName(c[1]) : countryName(c[1]); }
function critShort(c) {
  if (c[0] === "n") return `${flagOf(c[1])}<span>${esc(countryName(c[1]))}</span>`;
  return `<span>${esc(clubName(c[1]).replace(/\s(FC|CF|AFC|SC)$/, "").replace(/^(FC|AC|AS|SS|SSC|ACF|RC|RCD|VfL|VfB|TSG|SV|SL|OGC|Olympique)\s/, (m) => (["AC ", "AS "].includes(m) ? m : "")))}</span>`;
}
function fits(p, c) { return c[0] === "c" ? p.cl.some((x) => x[0] === c[1]) : p.nat === c[1]; }

GAMES.grid = {
  title: "Grid", color: "var(--g-grid)", icon: I.grid, desc: "Fill nine squares with players who fit both the row and the column.",
  howto: ["Each square needs a player who played for both the club in its row and the club (or country) in its column.", "Tap a square and search for a player. You have 9 guesses, and each player can be used once.",
    "Fill 6 or more squares to win. Spend 15 coins to see the initials of a player who fits."],
  status: (day) => statusPill("grid", day, (st) => `${st.cells.filter((x) => x).length}/9`),
  render(mode) {
    const day = dayNumber();
    const all = S.grids.grids;
    const fresh = () => ({ cells: Array(9).fill(null), left: 9, wrong: [], done: false, won: false });
    let idx, state;
    if (mode === "daily") {
      idx = dailyRef("grid", day); // matchdays already under way keep their original grid
      state = store.daily("grid", day) || fresh();
    }
    else {
      const P = practice("grid", (d) => { const ok = all.map((g, i) => [g, i]).filter(([g]) => g.d === d); return (ok.length ? ok : all.map((g, i) => [g, i]))[rand(ok.length || all.length)][1]; });
      idx = +P.key;
      state = P.state || (P.state = fresh());
    }
    const G = all[idx] || all[0];
    const filled = () => state.cells.filter((x) => x).length;
    const pts = () => filled() * 11 + (filled() === 9 ? 1 : 0);
    const save = () => { if (mode === "daily") store.setDaily("grid", day, state); else liveProgress("grid", pts()); };
    function end() {
      state.done = true;
      state.won = filled() >= 6;
      if (filled() === 9) award("grid_master");
      save();
      if (mode === "daily") finishDaily("grid", day, state.won, pts(), { found: filled() });
      else finishPractice("grid", pts());
    }
    function pickFor(cellIdx) {
      const r = G.r[Math.floor(cellIdx / 3)], c = G.c[cellIdx % 3];
      const { close } = sheet(`<div class="head"><div><h2>${esc(critLabel(r))} + ${esc(critLabel(c))}</h2><p>Name a player who fits both. ${plural(state.left, "guess", "guesses")} left.</p></div><button class="close" aria-label="Close">${I.close}</button></div><div class="pick"></div><div class="actions ghint"></div>`);
      const hintBox = $("#modal .ghint");
      hintBox.append(coinButton("Show initials of an answer", 15, () => {
        const s = sample(cellIdx);
        hintBox.innerHTML = s ? `<p class="hintline" style="margin:6px 0 0">Try someone with the initials ${esc(s.n.split(" ").map((w) => w[0]).join("."))}</p>` : "";
      }));
      const box = searchBox({ placeholder: "Search players", onPick: (p) => {
        close();
        if (state.cells.includes(p.id)) { toast(`${p.n} is already on your grid`); return; }
        state.left--;
        if (fits(p, r) && fits(p, c)) { state.cells[cellIdx] = p.id; toast(`${p.n} fits`, "good"); }
        else { state.wrong.push(p.id); toast(`${p.n} doesn't fit both`, "bad"); }
        if (state.left <= 0 || filled() === 9) end();
        else save();
        draw();
      } });
      $(".pick", $("#modal")).append(box);
      setTimeout(() => $("#modal .search input")?.focus(), 50);
    }
    function sample(cellIdx) {
      const r = G.r[Math.floor(cellIdx / 3)], c = G.c[cellIdx % 3];
      let best = null;
      for (const p of S.players) if (p.cl.length && fits(p, r) && fits(p, c) && !state.cells.includes(p.id) && (!best || p.fm > best.fm)) best = p;
      return best;
    }
    function card() {
      const squares = state.cells.map((x) => (x ? "g" : "x"));
      return { title: `${G.r.map(critLabel).join(", ")} against ${G.c.map(critLabel).join(", ")}`, score: `${filled()}/9`, scoreText: `${filled()}/9`, squares, cols: 3, sub: `${plural(state.wrong.length, "wrong guess", "wrong guesses")}`,
        text: `Football Legacy, Grid${mode === "daily" ? `, matchday ${day}` : ""}\n${[0, 1, 2].map((r) => [0, 1, 2].map((c) => (state.cells[r * 3 + c] ? "🟩" : "⬜")).join("")).join("\n")}\n${filled()}/9\n${SITE_URL}` };
    }
    function draw() {
      gameTop("grid", mode);
      app.append(question("Grid", "var(--g-grid)", "Fill the grid", "Each square needs a player who played for both clubs (or for the club and that country). 9 guesses, each player once. Club spells in the big five leagues, the Netherlands and Portugal count.", mode));
      app.append(h(`<div class="statusbar"><div class="count">${filled()}<span>/9 filled</span></div><div class="bookings">${plural(state.left, "guess", "guesses")} left</div></div>`));
      if (state.done) {
        app.append(finalBanner(state.won, filled(), 9, filled() === 9 ? "Full grid" : state.won ? "Well played" : "Out of guesses", "Empty squares show one possible answer."));
        app.append(resultActions("grid", mode, card(), idx));
      }
      const grid = h(`<div class="ggrid"><div class="corner"></div></div>`);
      G.c.forEach((c) => grid.append(h(`<div class="ghead">${critShort(c)}</div>`)));
      for (let r = 0; r < 3; r++) {
        grid.append(h(`<div class="ghead row">${critShort(G.r[r])}</div>`));
        for (let c = 0; c < 3; c++) {
          const i = r * 3 + c;
          const id = state.cells[i];
          if (id) { const p = S.byId.get(id); grid.append(h(`<button class="gcell ok" data-prof="${id}"><span>${flagOf(p.nat)}</span><b>${esc(p.n)}</b></button>`)); }
          else if (state.done) { const s = sample(i); grid.append(h(`<button class="gcell miss" ${s ? `data-prof="${s.id}"` : ""}><b>${s ? esc(s.n) : "–"}</b><small>possible answer</small></button>`)); }
          else { const b = h(`<button class="gcell" aria-label="Square ${i + 1}">+</button>`); b.onclick = () => pickFor(i); grid.append(b); }
        }
      }
      app.append(grid);
      if (state.wrong.length) app.append(h(`<div class="wrong">${state.wrong.map((id) => `<span data-prof="${id}">${esc(S.byId.get(id).n)}</span>`).join("")}</div>`));
      const act = h(`<div class="actions"></div>`);
      if (!state.done) act.append(button(filled() > 0 ? "Finish" : "Give up", I.flag, "quiet", () => { ask(filled() > 0 ? "End this grid now?" : "Give up this grid?", filled() > 0 ? "End grid" : "Give up").then((ok) => { if (ok && !state.done) { end(); draw(); } }); }));
      if (mode === "practice") act.append(button("Next grid", I.shuffle, "", () => nextPractice("grid")));
      app.append(act);
      app.append(footer());
    }
    draw();
  },
};

/* ================= WHO AM I ================= */
function whoamiClues(p) {
  const posName = { GK: "a goalkeeper", DEF: "a defender", MID: "a midfielder", FWD: "a forward" }[p.pos];
  const clubsById = p.cl.slice().sort((a, b) => (a[2] - a[1]) - (b[2] - b[1]));
  const car = p.car || p.cl.map((c) => [clubName(c[0]), c[1], 0]);
  const leagues = { GB1: "Premier League", ES1: "La Liga", IT1: "Serie A", L1: "Bundesliga", FR1: "Ligue 1", NL1: "Eredivisie", PO1: "Liga Portugal" };
  const out = [
    `I'm ${posName}${p.p2 ? ` (${p.p2})` : ""}.`,
    `I was born in ${p.by}.`,
    `I've played in ${p.lg.map((l) => leagues[l]).filter(Boolean).join(", ") || "Europe"}.`,
    `My senior career has ${plural(car.length, "club")}.`,
    `I scored ${p.g5} goals in ${p.a5} big-five league games (1995/96 to ${lastSeason()}).`,
    `I'm from ${countryName(p.nat)} ${flagOf(p.nat)}.`,
  ];
  if (clubsById[0]) out.push(`I had a spell at ${clubName(clubsById[0][0])}.`);
  if (clubsById.length > 1) out.push(`I spent the most seasons at ${clubName(clubsById[clubsById.length - 1][0])}.`);
  out.push(`My initials are ${p.n.split(" ").map((w) => w[0]).join(".")}.`);
  return out;
}
GAMES.whoami = {
  title: "Who Am I?", color: "var(--g-who)", icon: I.mask, desc: "Clues appear one by one. The fewer you need, the more you score.",
  howto: ["You start with one clue about a mystery player, and 100 points.", "Guess any time. Each wrong guess or extra clue costs 10 points.", "Solve it with 3 clues or fewer for the Sherlock badge."],
  status: (day) => statusPill("whoami", day, (st) => (st.won ? `${st.shown} clues` : "–")),
  render(mode) { withExtra(() => GAMES.whoami.play(mode)); },
  play(mode) {
    const day = dayNumber();
    const fresh = () => ({ shown: 1, guesses: [], done: false, won: false });
    let secretId, state;
    if (mode === "daily") { secretId = dailySecret("whoami", 53); state = store.daily("whoami", day) || fresh(); }
    else {
      const P = practice("whoami", (d) => { const pool = secretPool(d); return pool[rand(pool.length)]; });
      secretId = +P.key;
      state = P.state || (P.state = fresh());
    }
    const secret = S.byId.get(secretId);
    const clues = whoamiClues(secret);
    const pts = () => (state.won ? Math.max(10, 100 - (state.shown - 1) * 10) : 0);
    const save = () => { if (mode === "daily") store.setDaily("whoami", day, state); else liveProgress("whoami", Math.max(10, 100 - (state.shown - 1) * 10)); };
    const wrongAfterAll = () => state.guesses.filter((g) => g.after).length;
    function end(won) {
      state.done = true;
      state.won = won;
      if (won && state.shown <= 3) award("sherlock");
      save();
      if (mode === "daily") finishDaily("whoami", day, won, pts());
      else finishPractice("whoami", pts());
    }
    function guess(p) {
      if (state.done) return;
      if (state.guesses.some((g) => g.id === p.id)) { toast("You've already tried " + p.n); return; }
      const after = state.shown >= clues.length;
      state.guesses.push({ id: p.id, after });
      if (p.id === secretId) { toast("Correct!", "good"); end(true); }
      else {
        toast(`Not ${p.n}`, "bad");
        if (state.shown < clues.length) state.shown++;
        else if (wrongAfterAll() >= 3) end(false);
        save();
      }
      draw();
    }
    function card() {
      const squares = clues.map((_, i) => (i < state.shown - 1 ? "x" : i === state.shown - 1 ? (state.won ? "g" : "r") : "#24382c"));
      return { title: `It was ${secret.n}`, score: state.won ? `${pts()}` : "0", scoreText: state.won ? `${pts()} points` : "0 points",
        squares, cols: 9, sub: state.won ? `Solved with ${plural(state.shown, "clue")}` : "Not solved",
        text: `Football Legacy, Who Am I?${mode === "daily" ? `, matchday ${day}` : ""}\n${state.won ? `Solved with ${plural(state.shown, "clue")}: ${pts()} points` : "Not solved"}\n${SITE_URL}` };
    }
    function draw() {
      gameTop("whoami", mode);
      app.append(question("Who Am I?", "var(--g-who)", "Guess the player", "Start with one clue. Every wrong guess or extra clue costs 10 points from 100.", mode));
      if (state.done) {
        app.append(finalBanner(state.won, state.won ? pts() : 0, 100, secret.n, state.won ? `Solved with ${plural(state.shown, "clue")}.` : "Here are all the clues.", secretId));
        app.append(resultActions("whoami", mode, card(), secretId));
      } else app.append(h(`<div class="statusbar"><div class="count">${pts() || Math.max(10, 100 - (state.shown - 1) * 10)}<span> points up for grabs</span></div><div class="bookings">Clue ${state.shown} of ${clues.length}</div></div>`));
      const list = h(`<ol class="clue-list"></ol>`);
      clues.slice(0, state.done ? clues.length : state.shown).forEach((c, i) => list.append(h(`<li class="${i === state.shown - 1 && !state.done ? "new" : ""}"><span>${i + 1}</span><p>${esc(c)}</p></li>`)));
      app.append(list);
      if (!state.done) {
        app.append(searchBox({ placeholder: "Who am I?", onPick: guess }));
        const act = h(`<div class="actions" style="margin-top:0"></div>`);
        if (state.shown < clues.length) act.append(button("Next clue", I.bulb, "", () => { state.shown++; save(); draw(); }));
        act.append(button("Give up", I.flag, "quiet", () => { ask("Reveal the player?", "Give up").then((ok) => { if (ok) { end(false); draw(); } }) }));
        app.append(act);
      }
      const wrong = state.guesses.filter((g) => g.id !== secretId);
      if (wrong.length) app.append(h(`<div class="wrong">${wrong.map((g) => `<span data-prof="${g.id}">${esc(S.byId.get(g.id).n)}</span>`).join("")}</div>`));
      if (mode === "practice") { const a = h(`<div class="actions"></div>`); a.append(button("Next player", I.shuffle, "", () => nextPractice("whoami"))); app.append(a); }
      app.append(footer());
    }
    draw();
  },
};

/* ================= HIGHER OR LOWER (endless) ================= */
GAMES.higherlower = {
  title: "Higher or Lower", color: "var(--g-hl)", icon: I.updown, desc: "Who has more goals or games? Keep the run going as long as you can.",
  howto: ["Two players: you see the first one's big-five league goals or games.", "Decide whether the second player has more or fewer.", "One wrong call ends the run. Your best run goes on the leaderboard."],
  status: () => `<span class="res part">Best ${store.data.best.hl || 0}</span>`,
  render() {
    const pool = S.players.filter((p) => p.id > 0 && p.fm >= 300 && p.a5 >= 60);
    const STATS = [["g5", "big-five league goals"], ["a5", "big-five league games"]];
    const run = GAMES.higherlower.run || (GAMES.higherlower.run = { score: 0, a: null, b: null, stat: null, over: false, reveal: false });
    function ratioOk(x, y) {
      const hi = Math.max(x, y), lo = Math.max(1, Math.min(x, y));
      const r = hi / lo;
      return diff() === 1 ? r >= 1.6 : diff() === 3 ? r < 1.35 : r >= 1.08;
    }
    function nextPair(keepA) {
      run.stat = STATS[rand(STATS.length)];
      const a = keepA || pool[rand(pool.length)];
      let b = null;
      for (let i = 0; i < 400 && !b; i++) {
        const c = pool[rand(pool.length)];
        if (c.id !== a.id && c[run.stat[0]] !== a[run.stat[0]] && ratioOk(c[run.stat[0]], a[run.stat[0]])) b = c;
      }
      run.a = a.id;
      run.b = (b || pool[rand(pool.length)]).id;
      run.reveal = false;
    }
    if (!run.a) nextPair();
    function answer(higher) {
      if (run.reveal || run.over) return;
      const A = S.byId.get(run.a), B = S.byId.get(run.b);
      const k = run.stat[0];
      const ok = higher ? B[k] >= A[k] : B[k] <= A[k];
      run.reveal = true;
      draw(ok);
      setTimeout(() => {
        if (ok) {
          run.score++;
          if (run.score >= 10) award("hl10");
          if (run.score >= 25) award("hl25");
          nextPair(B);
        } else {
          run.over = true;
          store.data.best.hlGames = (store.data.best.hlGames || 0) + 1;
          if (run.score > (store.data.best.hl || 0)) store.data.best.hl = run.score;
          store.save();
          if (window.ONLINE) { window.ONLINE.submit("higherlower", dayNumber(), Math.min(100, run.score * 5), run.score >= 10, run.score); window.ONLINE.track("finish", "higherlower"); }
        }
        draw();
      }, ok ? 1100 : 1400);
    }
    function pcard(p, shownVal, cls) {
      return `<div class="hl-card ${cls}" data-prof="${p.id}" role="button" tabindex="0"><div class="hl-flag">${flagOf(p.nat)}</div><b>${esc(p.n)}</b><span>${esc(p.p2 || p.pos)}, born ${p.by ?? "?"}</span><div class="hl-val">${shownVal}</div><small>${esc(run.stat[1])}</small></div>`;
    }
    function draw(okFlash) {
      app.innerHTML = "";
      app.append(practiceBar("higherlower"));
      app.append(question("Higher or Lower", "var(--g-hl)", run.over ? `Run over at ${run.score}` : `Run: ${run.score}`, `Does the second player have more or fewer ${run.stat[1]} (1995/96 to ${lastSeason()})? Best run: ${store.data.best.hl || 0}.`, "endless"));
      const A = S.byId.get(run.a), B = S.byId.get(run.b);
      const k = run.stat[0];
      const box = h(`<div class="hl ${run.reveal ? (okFlash === false || run.over ? "bad" : "good") : ""}">${pcard(A, A[k], "")}<div class="hl-vs">vs</div>${pcard(B, run.reveal || run.over ? B[k] : "?", "mystery")}</div>`);
      app.append(box);
      if (run.over) {
        const pts = run.score;
        app.append(finalBanner(pts >= 10, pts, null, pts >= 10 ? "What a run" : "Run over", `${B.n} has ${B[k]} ${run.stat[1]}, ${A.n} has ${A[k]}.`));
        const act = resultActions("higherlower", "endless", { title: `Higher or Lower run`, score: `${pts}`, scoreText: `${pts} in a row`, squares: Array(Math.min(pts, 33)).fill("g").concat(["r"]), cols: 11, sub: `Best run: ${store.data.best.hl || 0}`,
          text: `Football Legacy, Higher or Lower\nI got ${pts} in a row. Best: ${store.data.best.hl || 0}\n${SITE_URL}` }, null);
        act.append(button("Play again", I.shuffle, "", () => { GAMES.higherlower.run = null; GAMES.higherlower.render(); }));
        app.append(act);
      } else if (!run.reveal) {
        const act = h(`<div class="hl-buttons"></div>`);
        act.append(button("Higher", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>', "primary big", () => answer(true)));
        act.append(button("Lower", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>', "big", () => answer(false)));
        app.append(act);
      }
      app.append(h(`<p class="note">Equal numbers count as right either way. Practice difficulty changes how close the numbers are.</p>`));
      app.append(footer());
    }
    draw();
  },
};
