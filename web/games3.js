/* Football Legacy: Who's Missing and Timeline. */
"use strict";

/** Small seeded random generator, so every player gets the same daily puzzle. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
/** Edit distance, used to forgive a typo in a typed name. */
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/* ================= WHO'S MISSING ================= */
const MISSING_TRIES = 3;
function nameMatches(typed, p) {
  const t = fold(typed).replace(/[^a-z]/g, "");
  if (t.length < 3) return false;
  const sur = answerOf(p.name).toLowerCase();
  const cands = [sur, fold(p.name).replace(/[^a-z]/g, ""), fold(p.full || p.name).replace(/[^a-z]/g, "")];
  return cands.some((c) => c === t || (c.length >= 6 && editDistance(c, t) <= 1));
}
GAMES.missing = {
  title: "Who's Missing", color: "var(--g-missing)", icon: I.missing,
  desc: "A famous starting XI with one player hidden. Name him.",
  howto: ["You see the starting XI of a famous match, with one player hidden.", "Type his name (the surname is enough). Small typos are forgiven.",
    "You have 3 tries. Each wrong try gives you a clue."],
  status: (day) => statusPill("missing", day, (st) => (st.won ? "Named" : "Missed")),
  render(mode) {
    const day = dayNumber();
    const all = S.lineups.lineups;
    const fresh = (hide) => ({ hide, tries: [], done: false, won: false });
    let idx, state;
    if (mode === "daily") {
      idx = dailyRef("missing", day);
      state = store.daily("missing", day) || fresh(Math.floor(seeded(day * 97 + idx)() * 11));
    } else {
      const P = practice("missing", (d) => {
        const ok = all.map((l, i) => [l, i]).filter(([l]) => (d === 1 ? l.d === 1 : d === 2 ? l.d <= 2 : true));
        return ok[rand(ok.length)][1];
      });
      idx = +P.key;
      state = P.state || (P.state = fresh(Math.floor(seeded(idx * 31 + 7)() * 11))); // same hidden player for everyone with this link
    }
    const LU = all[idx] || all[0];
    const p = LU.xi[state.hide] || LU.xi[0];
    const pts = () => (state.won ? [100, 70, 40][state.tries.length - 1] : 0);
    const save = () => { if (mode === "daily") store.setDaily("missing", day, state); else liveProgress("missing", pts()); };
    function end() {
      state.done = true;
      if (mode === "daily") finishDaily("missing", day, state.won, pts());
      else finishPractice("missing", pts());
    }
    function guess(v) {
      if (state.done || !v.trim()) return;
      if (state.tries.some((t) => fold(t) === fold(v))) { toast("You've already tried that"); return; }
      state.tries.push(v.trim());
      if (nameMatches(v, p)) { state.won = true; toast(`Yes! ${p.name}`, "good"); if (state.tries.length === 1) award("sharp_eye"); end(); }
      else if (state.tries.length >= MISSING_TRIES) { toast(`It was ${p.name}`, "bad"); end(); }
      else toast("Not him. Here's a clue", "bad");
      save();
      draw();
    }
    function card() {
      const sq = state.tries.map((_, i) => (state.won && i === state.tries.length - 1 ? "g" : "r"));
      return { title: `${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}`, score: state.won ? `${pts()}` : "0", scoreText: state.won ? `${state.tries.length}/3` : "X/3", squares: sq, cols: 3,
        sub: state.won ? `Named in ${plural(state.tries.length, "try", "tries")}` : "Not named",
        text: `Football Legacy, Who's Missing${mode === "daily" ? `, matchday ${day}` : ""}\n${LU.team}, ${LU.comp} ${LU.date.slice(0, 4)}\n${sq.map((c) => (c === "g" ? "🟩" : "🟥")).join("")} ${state.won ? state.tries.length : "X"}/3\n${SITE_URL}` };
    }
    function clues() {
      const n = state.tries.length;
      const sur = answerOf(p.name);
      const out = [`${esc(p.pos)}${p.num != null ? `, shirt ${esc(p.num)}` : ""}, ${flagOf(p.country)} ${esc(countryName(p.country))}`];
      if (n >= 1) out.push(`Surname has ${sur.length} letters and starts with ${esc(sur[0])}`);
      if (n >= 2) out.push(`Surname starts with ${esc(sur.slice(0, 3))}`);
      return out;
    }
    function draw() {
      gameTop("missing", mode);
      app.append(question("Who's Missing", "var(--g-missing)", LU.team, `${LU.comp} against ${LU.opponent}, ${longDate(LU.date)}. Final score ${LU.score}.`, mode));
      app.append(h(`<div class="statusbar"><div class="count">${MISSING_TRIES - state.tries.length}<span> ${state.tries.length === MISSING_TRIES - 1 ? "try" : "tries"} left</span></div><div class="bookings">Name the hidden player</div></div>`));
      if (state.done) {
        app.append(finalBanner(state.won, state.won ? pts() : 0, 100, state.won ? "Found him" : "Not this time", `${state.won ? "It was" : "The missing player was"} ${p.name}.`));
        app.append(resultActions("missing", mode, card(), idx));
      } else {
        app.append(h(`<ul class="mclues">${clues().map((c, i) => `<li class="${i && i === state.tries.length ? "new" : ""}">${c}</li>`).join("")}</ul>`));
        const form = h(`<form class="guessform"><input type="text" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Type his name" aria-label="Player name"><button class="btn primary" type="submit"><span>Guess</span></button></form>`);
        form.onsubmit = (e) => { e.preventDefault(); guess($("input", form).value); };
        app.append(form);
        if (state.tries.length) app.append(h(`<div class="wrong">${state.tries.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`));
        const gu = h(`<div class="actions" style="margin-top:0"></div>`);
        gu.append(button("Give up", I.flag, "quiet", () => ask("Give up and see who's missing?", "Give up").then((ok) => {
          if (!ok || state.done) return;
          state.won = false;
          end();
          save();
          draw();
        })));
        app.append(gu);
        setTimeout(() => { const i = $("input", form); if (i && matchMedia("(pointer:fine)").matches) i.focus(); }, 50);
      }
      const pitch = h(`<div class="pitch">${PITCH_LINES}</div>`);
      LU.xi.forEach((q, i) => {
        const hidden = i === state.hide;
        const label = hidden ? `<span class="nm">${state.done ? esc(shortName(q.name)) : "?"}</span>` : `<span class="nm" title="${esc(q.name)}">${esc(shortName(q.name))}</span>`;
        pitch.append(h(`<div class="pl ${hidden ? (state.done ? (state.won ? "solved" : "failed") : "mystery") : "known"}" style="left:${q.xy[0]}%;bottom:${q.xy[1]}%">${shirt(q.num, q.country, POS_SHORT[q.pos])}${label}</div>`));
      });
      app.append(pitch);
      if (mode === "practice") {
        const act = h(`<div class="actions"></div>`);
        act.append(button("Next line-up", I.shuffle, "", () => nextPractice("missing")));
        app.append(act);
      }
      app.append(footer());
    }
    draw();
  },
};

/* ================= TIMELINE ================= */
const TIMELINE_TRIES = 3;
const BIG_CLUBS = [418, 131, 13, 985, 281, 31, 631, 11, 148, 506, 5, 46, 6195, 12, 583, 27, 16];
let TL_POOL = null;
/** Events from the data: big transfers (with fees) and first seasons at Europe's biggest clubs. */
function timelinePool() {
  if (TL_POOL) return TL_POOL;
  const ev = [];
  const money = (m) => (m >= 1 ? `€${Math.round(m)}m` : `€${Math.round(m * 1000)}k`);
  for (const p of S.players) {
    if (p.fm >= 500 && p.tr) for (const [y, fee, from, to, loan] of p.tr) {
      if (!loan && fee >= 25 && y >= 1995) ev.push({ y, t: `${p.n} joins ${to} from ${from} for ${money(fee)}`, k: "transfer", id: p.id });
    }
    if (p.fm >= 600 && p.cl) for (const [club, first] of p.cl) {
      if (BIG_CLUBS.includes(club) && first >= 1995) ev.push({ y: first, t: `${p.n} plays his first season for ${clubName(club)} (${first}/${String(first + 1).slice(2)})`, k: "first", id: p.id });
    }
  }
  TL_POOL = ev;
  return ev;
}
function timelineSet(seed) {
  const pool = timelinePool();
  const r = seeded(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const pick = [];
    const years = new Set(), people = new Set();
    let guard = 0;
    while (pick.length < 5 && guard++ < 400) {
      const e = pool[Math.floor(r() * pool.length)];
      if ([...years].some((y) => Math.abs(y - e.y) < 1) || people.has(e.id)) continue;
      pick.push(e); years.add(e.y); people.add(e.id);
    }
    const span = Math.max(...pick.map((e) => e.y)) - Math.min(...pick.map((e) => e.y));
    if (pick.length === 5 && span <= 22 && pick.some((e) => e.k === "transfer")) return pick;
  }
  return pool.slice(0, 5);
}
GAMES.timeline = {
  title: "Timeline", color: "var(--g-timeline)", icon: I.timeline,
  desc: "Put five football moments in the order they happened.",
  howto: ["You get five moments: big transfers and players' first seasons at Europe's biggest clubs.", "Tap them from oldest to newest, then check your order.",
    "Moments in the right place turn green and stay put. You have 3 tries to get them all."],
  status: (day) => statusPill("timeline", day, (st) => (st.won ? `${st.tries}/3` : "Missed")),
  render(mode) { withExtra(() => this.play(mode)); },
  play(mode) {
    const day = dayNumber();
    const fresh = () => ({ tries: 0, locked: [], order: [], done: false, won: false, last: [] });
    let seed, state;
    if (mode === "daily") {
      seed = dailyRef("timeline", day);
      state = store.daily("timeline", day) || fresh();
    } else {
      const P = practice("timeline", () => 1 + rand(100000));
      seed = +P.key;
      state = P.state || (P.state = fresh());
    }
    const events = timelineSet(seed);
    const right = events.map((e, i) => [e, i]).sort((a, b) => a[0].y - b[0].y || a[0].t.localeCompare(b[0].t)).map(([, i]) => i);
    const shown = shuffleSeeded(events.map((_, i) => i), seed + 3);
    const pts = () => (state.won ? [100, 70, 40][state.tries - 1] : state.locked.length * 10);
    const save = () => { if (mode === "daily") store.setDaily("timeline", day, state); else liveProgress("timeline", pts()); };
    // order[k] = event index the player put in slot k; locked slots are already right.
    const slotOf = (ev) => state.order.indexOf(ev);
    function tap(ev) {
      if (state.done) return;
      const k = slotOf(ev);
      if (k >= 0) { if (!state.locked.includes(k)) state.order[k] = undefined; }
      else {
        let free = 0;
        while (free < 5 && state.order[free] !== undefined && state.order[free] !== null) free++;
        if (free < 5) state.order[free] = ev;
      }
      save();
      draw();
    }
    function check() {
      if (state.order.filter((x) => x !== undefined && x !== null).length < 5) { toast("Place all five moments first"); return; }
      state.tries++;
      state.last = state.order.slice();
      state.locked = [0, 1, 2, 3, 4].filter((k) => state.order[k] === right[k]);
      if (state.locked.length === 5) { state.won = true; state.done = true; toast("Perfect order", "good"); if (state.tries === 1) award("historian"); }
      else if (state.tries >= TIMELINE_TRIES) { state.done = true; state.order = right.slice(); toast("Here's the right order", "bad"); }
      else {
        toast(`${plural(state.locked.length, "moment")} in the right place`, state.locked.length ? "" : "bad");
        state.order = state.order.map((ev, k) => (state.locked.includes(k) ? ev : undefined));
      }
      save();
      if (state.done) {
        if (mode === "daily") finishDaily("timeline", day, state.won, pts());
        else finishPractice("timeline", pts());
      }
      draw();
    }
    function card() {
      const sq = [0, 1, 2, 3, 4].map((k) => (state.locked.includes(k) || state.won ? "g" : "r"));
      return { title: "Football Timeline", score: state.won ? `${state.tries}/3` : "X/3", scoreText: state.won ? `${state.tries}/3` : "X/3", squares: sq, cols: 5,
        sub: state.won ? `In order in ${plural(state.tries, "try", "tries")}` : `${state.locked.length} of 5 placed`,
        text: `Football Legacy, Timeline${mode === "daily" ? `, matchday ${day}` : ""}\n${sq.map((c) => (c === "g" ? "🟩" : "🟥")).join("")} ${state.won ? state.tries : "X"}/3\n${SITE_URL}` };
    }
    function draw() {
      gameTop("timeline", mode);
      app.append(question("Timeline", "var(--g-timeline)", "Oldest to newest", "Tap the five moments in the order they happened, then check.", mode));
      app.append(h(`<div class="statusbar"><div class="count">${TIMELINE_TRIES - state.tries}<span> ${TIMELINE_TRIES - state.tries === 1 ? "try" : "tries"} left</span></div><div class="bookings">${state.locked.length}/5 locked in</div></div>`));
      if (state.done) {
        app.append(finalBanner(state.won, pts(), 100, state.won ? "Perfect order" : "Not quite", state.won ? `Done in ${plural(state.tries, "try", "tries")}.` : "Here's how it really went."));
        app.append(resultActions("timeline", mode, card(), seed));
      }
      const slots = h(`<ol class="tl-slots"></ol>`);
      for (let k = 0; k < 5; k++) {
        const ev = state.order[k];
        const e = ev !== undefined && ev !== null ? events[ev] : null;
        const li = h(`<li class="${state.locked.includes(k) || (state.done && state.won) ? "ok" : state.done ? "shown" : ""} ${e ? "" : "empty"}"><span class="tl-n">${k + 1}</span><span class="tl-t">${e ? esc(e.t) : k === 0 ? "Oldest" : k === 4 ? "Newest" : ""}</span>${e && state.done ? `<b class="tl-y">${e.y}</b>` : ""}</li>`);
        if (e && !state.done && !state.locked.includes(k)) { li.setAttribute("role", "button"); li.tabIndex = 0; li.onclick = () => tap(ev); }
        slots.append(li);
      }
      app.append(slots);
      if (!state.done) {
        const left = shown.filter((ev) => slotOf(ev) < 0);
        if (left.length) {
          app.append(h(`<h3 class="section">Moments</h3>`));
          const box = h(`<div class="tl-pool"></div>`);
          for (const ev of left) {
            const b = h(`<button class="tl-card">${esc(events[ev].t)}</button>`);
            b.onclick = () => tap(ev);
            box.append(b);
          }
          app.append(box);
        }
        const act = h(`<div class="actions"></div>`);
        act.append(button("Check order", I.check || "", "primary", check));
        act.append(button("Give up", I.flag, "quiet", () => ask("Give up and see the right order?", "Give up").then((ok) => {
          if (!ok || state.done) return;
          state.done = true;
          state.won = false;
          state.order = right.slice();
          save();
          if (mode === "daily") finishDaily("timeline", day, false, pts());
          else finishPractice("timeline", pts());
          draw();
        })));
        app.append(act);
        app.append(h(`<p class="note">Tap a placed moment to take it back out.</p>`));
      }
      if (mode === "practice") {
        const act = h(`<div class="actions"></div>`);
        act.append(button("New timeline", I.shuffle, "", () => nextPractice("timeline")));
        app.append(act);
      }
      app.append(footer());
    }
    draw();
  },
};
