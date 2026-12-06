/* Football Legacy: Transfer Trail, Kit Quiz, Draft, Speed Top 10 and the Weekly challenge. */
"use strict";

/* ================= TRANSFER TRAIL ================= */
const TRAIL_TRIES = 6;
function trailPool(level) {
  return secretPool(level).filter((id) => { const p = S.byId.get(id); return p.tr && p.tr.length >= 2; });
}
GAMES.transfer = {
  title: "Transfer Trail", color: "var(--g-trail)", icon: I.trail, desc: "Follow the money: guess the player from his transfer fees.",
  howto: ["You see a player's paid transfers: the year and the fee, but not the clubs.", "Guess who it is. Every miss reveals the clubs of one more transfer.", "Solve it from the fees alone for the Follow the money badge."],
  status: (day) => statusPill("transfer", day, (st) => (st.won ? `${st.guesses.length}/${TRAIL_TRIES}` : "–")),
  render(mode) { withExtra(() => GAMES.transfer.play(mode)); },
  play(mode) {
    const day = dayNumber();
    const fresh = () => ({ guesses: [], shown: 0, done: false, won: false });
    let secretId, state;
    if (mode === "daily") {
      const pool = trailPool(2);
      const order = shuffleSeeded(pool, 71);
      secretId = order[(day - 1 + order.length * 100) % order.length];
      state = store.daily("transfer", day) || fresh();
    } else {
      const P = practice("transfer", (d) => { const pool = trailPool(d); return pool[rand(pool.length)]; });
      secretId = +P.key;
      state = P.state || (P.state = fresh());
    }
    const secret = S.byId.get(secretId);
    const tr = secret.tr || [];
    const pts = () => (state.won ? Math.max(10, 100 - (state.solvedAt ?? state.shown) * 15) : 0);
    const save = () => { if (mode === "daily") store.setDaily("transfer", day, state); else liveProgress("transfer", pts()); };
    const total = tr.reduce((a, t) => a + t[1], 0);
    function end(won) {
      state.done = true;
      state.won = won;
      state.solvedAt = state.shown;
      state.shown = tr.length;
      if (won && state.solvedAt === 0) award("trail_blazer");
      save();
      if (mode === "daily") finishDaily("transfer", day, won, pts());
      else finishPractice("transfer", pts());
    }
    function guess(p) {
      if (state.done) return;
      if (state.guesses.includes(p.id)) { toast("You've already tried " + p.n); return; }
      state.guesses.push(p.id);
      if (p.id === secretId) { toast("That's him!", "good"); end(true); }
      else {
        toast(`Not ${p.n}`, "bad");
        state.shown = Math.min(tr.length, state.shown + 1);
        if (state.guesses.length >= TRAIL_TRIES) end(false); else save();
      }
      draw();
    }
    const money = (m) => (m >= 1 ? `€${m % 1 ? m.toFixed(1) : m}m` : `€${Math.round(m * 1000)}k`);
    function card() {
      const sq = state.guesses.map((id) => (id === secretId ? "g" : "r"));
      return { title: state.won ? `${secret.n}: ${money(total)} in fees` : `It was ${secret.n}`, score: state.won ? `${state.guesses.length}/${TRAIL_TRIES}` : "X",
        scoreText: state.won ? `${state.guesses.length}/${TRAIL_TRIES}` : "X", squares: sq, cols: 6, sub: state.won ? `Solved with ${plural(state.solvedAt, "club move")} showing` : "Not this time",
        text: `Football Legacy, Transfer Trail${mode === "daily" ? `, matchday ${day}` : ""}\n${sq.map((c) => (c === "g" ? "🟩" : "🟥")).join("")}\n${SITE_URL}` };
    }
    function draw() {
      gameTop("transfer", mode);
      app.append(question("Transfer Trail", "var(--g-trail)", "Whose transfer trail is this?", `${plural(tr.length, "paid transfer")} worth ${money(total)} in total (Transfermarkt figures). ${TRAIL_TRIES} guesses; every miss shows one more move.`, mode));
      if (state.done) {
        app.append(finalBanner(state.won, state.won ? state.guesses.length : "X", state.won ? TRAIL_TRIES : null, secret.n, state.won ? `Solved with ${plural(state.solvedAt, "club move")} showing.` : "Here's his full trail.", secretId));
        app.append(resultActions("transfer", mode, card(), secretId));
      }
      const ol = h(`<ol class="path" style="--game:var(--g-trail)"></ol>`);
      tr.forEach((t, i) => {
        const vis = i < state.shown;
        ol.append(h(`<li class="on"><span class="dot"></span><span class="yr">${t[0]}</span><span class="club"><span class="fee">${money(t[1])}</span>${t[4] ? " <em>loan fee</em>" : ""}
          <small>${vis ? `${esc(t[2])} → ${esc(t[3])}` : "Clubs hidden"}</small></span></li>`));
      });
      app.append(ol);
      if (!state.done) {
        app.append(h(`<div class="statusbar"><div class="count">${TRAIL_TRIES - state.guesses.length}<span> guesses left</span></div></div>`));
        app.append(searchBox({ placeholder: "Who is it?", onPick: guess }));
        const act = h(`<div class="actions" style="margin-top:0"></div>`);
        if (state.shown < tr.length) act.append(button("Show next move", I.bulb, "", () => { state.shown++; save(); draw(); }));
        act.append(button("Give up", I.flag, "quiet", () => { if (confirm("Reveal the player?")) { end(false); draw(); } }));
        app.append(act);
      }
      const wrong = state.guesses.filter((id) => id !== secretId);
      if (wrong.length) app.append(h(`<div class="wrong">${wrong.map((id) => `<span data-prof="${id}">${esc(S.byId.get(id).n)}</span>`).join("")}</div>`));
      if (mode === "practice") { const a = h(`<div class="actions"></div>`); a.append(button("Next player", I.shuffle, "", () => nextPractice("transfer"))); app.append(a); }
      app.append(footer());
    }
    draw();
  },
};

/* ================= KIT QUIZ ================= */
// Home kits, founding years and grounds of well-known European clubs.
// pattern: plain | stripes | hoops | sleeves | halves | band (horizontal chest band) | vband (central vertical band) | sash
const KITS = [
  ["Arsenal", "England", "London", 1886, "Emirates Stadium", "#db0007", "#ffffff", "sleeves"],
  ["Chelsea", "England", "London", 1905, "Stamford Bridge", "#034694", "#ffffff", "plain"],
  ["Liverpool", "England", "Liverpool", 1892, "Anfield", "#c8102e", "#ffffff", "plain"],
  ["Manchester United", "England", "Manchester", 1878, "Old Trafford", "#da291c", "#000000", "plain"],
  ["Manchester City", "England", "Manchester", 1880, "Etihad Stadium", "#6cabdd", "#ffffff", "plain"],
  ["Tottenham Hotspur", "England", "London", 1882, "Tottenham Hotspur Stadium", "#ffffff", "#132257", "plain"],
  ["Newcastle United", "England", "Newcastle", 1892, "St James' Park", "#ffffff", "#000000", "stripes"],
  ["Aston Villa", "England", "Birmingham", 1874, "Villa Park", "#670e36", "#95bfe5", "sleeves"],
  ["West Ham United", "England", "London", 1895, "London Stadium", "#7a263a", "#1bb1e7", "sleeves"],
  ["Real Madrid", "Spain", "Madrid", 1902, "Santiago Bernabéu", "#ffffff", "#c9a64a", "plain"],
  ["Barcelona", "Spain", "Barcelona", 1899, "Camp Nou", "#004d98", "#a50044", "stripes"],
  ["Atlético Madrid", "Spain", "Madrid", 1903, "Metropolitano", "#ffffff", "#cb3524", "stripes"],
  ["Athletic Club", "Spain", "Bilbao", 1898, "San Mamés", "#ffffff", "#ee2523", "stripes"],
  ["Real Betis", "Spain", "Seville", 1907, "Benito Villamarín", "#ffffff", "#00954c", "stripes"],
  ["Sevilla", "Spain", "Seville", 1890, "Ramón Sánchez-Pizjuán", "#ffffff", "#d81e05", "plain"],
  ["Valencia", "Spain", "Valencia", 1919, "Mestalla", "#ffffff", "#000000", "plain"],
  ["Juventus", "Italy", "Turin", 1897, "Allianz Stadium", "#ffffff", "#000000", "stripes"],
  ["AC Milan", "Italy", "Milan", 1899, "San Siro", "#000000", "#fb090b", "stripes"],
  ["Inter", "Italy", "Milan", 1908, "San Siro", "#000000", "#0068a8", "stripes"],
  ["Roma", "Italy", "Rome", 1927, "Stadio Olimpico", "#8e1f2f", "#f0bc42", "plain"],
  ["Lazio", "Italy", "Rome", 1900, "Stadio Olimpico", "#87d8f7", "#ffffff", "plain"],
  ["Napoli", "Italy", "Naples", 1926, "Stadio Diego Armando Maradona", "#12a0d7", "#ffffff", "plain"],
  ["Fiorentina", "Italy", "Florence", 1926, "Stadio Artemio Franchi", "#482e92", "#ffffff", "plain"],
  ["Bayern Munich", "Germany", "Munich", 1900, "Allianz Arena", "#dc052d", "#ffffff", "plain"],
  ["Borussia Dortmund", "Germany", "Dortmund", 1909, "Signal Iduna Park", "#fde100", "#000000", "plain"],
  ["Schalke 04", "Germany", "Gelsenkirchen", 1904, "Veltins-Arena", "#004d9d", "#ffffff", "plain"],
  ["Werder Bremen", "Germany", "Bremen", 1899, "Weserstadion", "#1d9053", "#ffffff", "plain"],
  ["Paris Saint-Germain", "France", "Paris", 1970, "Parc des Princes", "#004170", "#da291c", "vband"],
  ["Marseille", "France", "Marseille", 1899, "Stade Vélodrome", "#ffffff", "#2faee0", "plain"],
  ["Monaco", "France", "Monaco", 1924, "Stade Louis II", "#ffffff", "#e7001b", "sash"],
  ["Ajax", "Netherlands", "Amsterdam", 1900, "Johan Cruijff ArenA", "#ffffff", "#d2122e", "vband"],
  ["PSV", "Netherlands", "Eindhoven", 1913, "Philips Stadion", "#ffffff", "#ed1c24", "stripes"],
  ["Feyenoord", "Netherlands", "Rotterdam", 1908, "De Kuip", "#ffffff", "#e30613", "halves"],
  ["Benfica", "Portugal", "Lisbon", 1904, "Estádio da Luz", "#e83030", "#ffffff", "plain"],
  ["Porto", "Portugal", "Porto", 1893, "Estádio do Dragão", "#ffffff", "#00428c", "stripes"],
  ["Sporting CP", "Portugal", "Lisbon", 1906, "Estádio José Alvalade", "#ffffff", "#008057", "hoops"],
  ["Celtic", "Scotland", "Glasgow", 1887, "Celtic Park", "#ffffff", "#018749", "hoops"],
  ["Rangers", "Scotland", "Glasgow", 1872, "Ibrox Stadium", "#1b458f", "#ffffff", "plain"],
];
const KIT_ROUNDS = 10;
function kitSvg(k) {
  const [, , , , , a, b, pat] = k;
  const id = "k" + Math.random().toString(36).slice(2, 7);
  let fill = "";
  if (pat === "stripes") for (let x = 0; x < 50; x += 10) fill += `<rect x="${x}" y="0" width="5" height="46" fill="${b}"/>`;
  else if (pat === "hoops") for (let y = 8; y < 46; y += 10) fill += `<rect x="0" y="${y}" width="50" height="5" fill="${b}"/>`;
  else if (pat === "sleeves") fill = `<rect x="0" y="0" width="12" height="46" fill="${b}"/><rect x="38" y="0" width="12" height="46" fill="${b}"/>`;
  else if (pat === "halves") fill = `<rect x="25" y="0" width="25" height="46" fill="${b}"/>`;
  else if (pat === "vband") fill = `<rect x="19" y="0" width="12" height="46" fill="${b}"/>`;
  else if (pat === "sash") fill = `<polygon points="0,46 0,34 50,0 50,12" fill="${b}"/>`;
  const path = "M17 2 8 6 1 14l6 7 4-3v26h28V18l4 3 6-7-7-8-9-4c-2 4-5 6-8 6s-6-2-8-6z";
  return `<svg viewBox="0 0 50 46" aria-hidden="true"><defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs>
    <g clip-path="url(#${id})"><rect width="50" height="46" fill="${a}"/>${fill}</g>
    <path d="${path}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width=".6"/><path d="M17 2c2 4 5 6 8 6s6-2 8-6" fill="none" stroke="${pat === "plain" ? b : "rgba(0,0,0,.35)"}" stroke-width="1.4"/></svg>`;
}
function kitRounds(seed) {
  const order = shuffleSeeded(KITS.map((_, i) => i), seed).slice(0, KIT_ROUNDS);
  return order.map((ans, r) => {
    const same = KITS.map((k, i) => i).filter((i) => i !== ans && KITS[i][1] === KITS[ans][1]);
    const others = KITS.map((k, i) => i).filter((i) => i !== ans && KITS[i][1] !== KITS[ans][1]);
    const pool = shuffleSeeded(same, seed + r).slice(0, 2).concat(shuffleSeeded(others, seed * 7 + r));
    return { ans, opts: shuffleSeeded([ans, ...pool.slice(0, 3)], seed + r * 13) };
  });
}
GAMES.kits = {
  title: "Kit Quiz", color: "var(--g-kits)", icon: I.kit, desc: "Name the club from its home colours and the year it was founded.",
  howto: ["You see a home shirt in a club's colours and the year the club was founded. No badges.", "Pick the club from four options. 10 rounds.", "A right answer scores 2. Revealing the city and ground first makes it worth 1."],
  status: (day) => statusPill("kits", day, (st) => `${st.answers.filter((a) => a.ok).length}/${KIT_ROUNDS}`),
  render(mode) {
    const day = dayNumber();
    const fresh = () => ({ round: 0, answers: [], hint: false, done: false, won: false });
    let seed, state;
    if (mode === "daily") { seed = 5000 + day; state = store.daily("kits", day) || fresh(); }
    else {
      const P = practice("kits", () => 1 + rand(100000));
      seed = +P.key;
      state = P.state || (P.state = fresh());
    }
    const rounds = kitRounds(seed);
    const score = () => state.answers.reduce((a, x) => a + (x.ok ? (x.hint ? 1 : 2) : 0), 0);
    const pts = () => score() * 5;
    const save = () => { if (mode === "daily") store.setDaily("kits", day, state); else liveProgress("kits", pts()); };
    let lastPick = null;
    function end() {
      state.done = true;
      state.won = score() >= 14;
      if (state.answers.every((a) => a.ok)) award("kit_master");
      save();
      if (mode === "daily") finishDaily("kits", day, state.won, pts());
      else finishPractice("kits", pts());
    }
    function pick(i) {
      if (state.done || lastPick != null) return;
      const R = rounds[state.round];
      const ok = i === R.ans;
      state.answers.push({ ok, hint: state.hint });
      lastPick = i;
      draw();
      setTimeout(() => {
        lastPick = null;
        state.hint = false;
        state.round++;
        if (state.round >= KIT_ROUNDS) end(); else save();
        draw();
      }, ok ? 700 : 1300);
    }
    function card() {
      const squares = state.answers.map((a) => (a.ok ? (a.hint ? "y" : "g") : "r"));
      return { title: "Kit Quiz: clubs by colours", score: `${state.answers.filter((a) => a.ok).length}/10`, scoreText: `${score()}/20 points`, squares, cols: 10, sub: `${score()} of 20 points`,
        text: `Football Legacy, Kit Quiz${mode === "daily" ? `, matchday ${day}` : ""}\n${squares.map((c) => ({ g: "🟩", y: "🟨", r: "🟥" }[c])).join("")} ${score()}/20\n${SITE_URL}` };
    }
    function draw() {
      gameTop("kits", mode);
      app.append(question("Kit Quiz", "var(--g-kits)", state.done ? "Full time" : `Round ${state.round + 1} of ${KIT_ROUNDS}`, "Which club wears this home shirt? Colours are simplified, no badges.", mode));
      app.append(h(`<div class="dots">${Array.from({ length: KIT_ROUNDS }, (_, i) => { const a = state.answers[i]; return `<i class="${a ? (a.ok ? (a.hint ? "y" : "g") : "r") : ""} ${i === state.round && !state.done ? "now" : ""}"></i>`; }).join("")}</div>`));
      if (state.done) {
        app.append(finalBanner(state.won, score(), 20, state.won ? "Kit expert" : "Not bad", `${state.answers.filter((a) => a.ok).length} of 10 clubs named.`));
        app.append(resultActions("kits", mode, card(), seed));
        if (mode === "practice") { const a = h(`<div class="actions"></div>`); a.append(button("New quiz", I.shuffle, "", () => nextPractice("kits"))); app.append(a); }
        app.append(footer());
        return;
      }
      const R = rounds[state.round];
      const k = KITS[R.ans];
      const facts = [`Founded ${k[3]}`];
      if (state.hint) facts.push(`${flagOf(k[1])} ${k[2]}`, k[4]);
      app.append(h(`<div class="kitstage">${kitSvg(k)}<div class="kitfacts">${facts.map((f) => `<span class="clue">${esc(f)}</span>`).join("")}</div></div>`));
      const opts = h(`<div class="options"></div>`);
      R.opts.forEach((i) => {
        const cls = lastPick == null ? "" : i === R.ans ? "right" : i === lastPick ? "wrongpick" : "";
        const b = h(`<button class="option ${cls}">${esc(KITS[i][0])}</button>`);
        b.onclick = () => pick(i);
        opts.append(b);
      });
      app.append(opts);
      if (!state.hint && lastPick == null) {
        const a = h(`<div class="actions"></div>`);
        a.append(button("Show city and ground (−1 point)", I.bulb, "", () => { state.hint = true; save(); draw(); }));
        app.append(a);
      }
      app.append(footer());
    }
    draw();
  },
};

/* ================= DRAFT ================= */
const DRAFT_SLOTS = [["GK", "Goalkeeper"], ["DEF", "Right-back"], ["DEF", "Centre-back"], ["DEF", "Centre-back"], ["DEF", "Left-back"],
  ["MID", "Midfield"], ["MID", "Midfield"], ["MID", "Midfield"], ["FWD", "Right wing"], ["FWD", "Striker"], ["FWD", "Left wing"]];
const draftRating = (p) => (p.pos === "GK" ? p.a5 : p.a5 + 2 * p.g5);
function draftSetup(seed) {
  const pool = S.players.filter((p) => p.id > 0 && p.pv >= 5 && p.a5 >= 80 && p.fm >= 300);
  const used = new Set();
  const slots = DRAFT_SLOTS.map(([pos, label], si) => {
    const cands = shuffleSeeded(pool.filter((p) => p.pos === pos && !used.has(p.id)), seed * 31 + si).slice(0, 3);
    cands.forEach((p) => used.add(p.id));
    return { pos, label, opts: cands.map((p) => p.id) };
  });
  const maxSum = slots.reduce((a, s) => a + Math.max(...s.opts.map((id) => S.byId.get(id).pv)), 0);
  const minSum = slots.reduce((a, s) => a + Math.min(...s.opts.map((id) => S.byId.get(id).pv)), 0);
  const budget = Math.max(Math.round(minSum * 1.15), Math.round(maxSum * 0.62 / 5) * 5);
  // Best possible team within budget, by brute force with pruning (3^11 combinations at most).
  let best = 0;
  const opts = slots.map((s) => s.opts.map((id) => { const p = S.byId.get(id); return [p.pv, draftRating(p)]; }));
  const maxRest = opts.map((_, i) => opts.slice(i).reduce((a, o) => a + Math.max(...o.map((x) => x[1])), 0));
  (function dfs(i, cost, score) {
    if (cost > budget) return;
    if (i === opts.length) { if (score > best) best = score; return; }
    if (score + maxRest[i] <= best) return;
    for (const [c, r] of opts[i]) dfs(i + 1, cost + c, score + r);
  })(0, 0, 0);
  return { slots, budget, best };
}
GAMES.draft = {
  title: "Draft", color: "var(--g-draft)", icon: I.draft, desc: "Build the best XI you can afford. Do you know who really delivered?",
  howto: ["Pick one of three players for every position. Each has a price: his peak market value.", "Stay within the budget. Players are scored on their big-five league careers: games, plus goals for outfield players.",
    "Your score is how close you get to the best possible XI. 80% or more wins."],
  status: (day) => statusPill("draft", day, (st) => `${st.pct}%`),
  render(mode) {
    const day = dayNumber();
    const fresh = () => ({ picks: Array(11).fill(null), done: false, won: false, pct: 0 });
    let seed, state;
    if (mode === "daily") { seed = 9000 + day; state = store.daily("draft", day) || fresh(); }
    else {
      const P = practice("draft", () => 1 + rand(100000));
      seed = +P.key;
      state = P.state || (P.state = fresh());
    }
    const D = draftSetup(seed);
    const save = () => { if (mode === "daily") store.setDaily("draft", day, state); };
    const spent = () => state.picks.reduce((a, id) => a + (id ? S.byId.get(id).pv : 0), 0);
    const score = () => state.picks.reduce((a, id) => a + (id ? draftRating(S.byId.get(id)) : 0), 0);
    const fmt = (m) => `€${m % 1 ? m.toFixed(1) : m}m`;
    function submit() {
      state.done = true;
      state.pct = Math.round((100 * score()) / D.best);
      state.won = state.pct >= 80;
      if (state.pct >= 95) award("draft_genius");
      save();
      if (mode === "daily") finishDaily("draft", day, state.won, state.pct);
      else finishPractice("draft", state.pct);
      draw();
    }
    function card() {
      const squares = state.picks.map((id, i) => { const best = Math.max(...D.slots[i].opts.map((o) => draftRating(S.byId.get(o)))); return draftRating(S.byId.get(id)) === best ? "g" : "x"; });
      return { title: `My XI cost ${fmt(spent())} of ${fmt(D.budget)}`, score: `${state.pct}%`, scoreText: `${state.pct}%`, squares, cols: 11, sub: `${score()} legacy points`,
        text: `Football Legacy, Draft${mode === "daily" ? `, matchday ${day}` : ""}\nMy XI scored ${state.pct}% of the best possible team\n${SITE_URL}` };
    }
    function draw() {
      gameTop("draft", mode);
      app.append(question("Draft", "var(--g-draft)", "Build your best XI", `Budget ${fmt(D.budget)}. Prices are peak market values (Transfermarkt). Players score on their big-five league careers, 1995/96 to 2024/25.`, mode));
      const left = D.budget - spent();
      app.append(h(`<div class="budget ${left < 0 ? "over" : ""}"><span class="muted">Budget left</span><b>${fmt(Math.round(left * 10) / 10)}</b></div>`));
      if (state.done) {
        app.append(finalBanner(state.won, `${state.pct}%`, null, state.won ? "Shrewd business" : "Room to improve", `${score()} legacy points. The best affordable XI scored ${D.best}. Gold borders show the best pick in each position.`));
        app.append(resultActions("draft", mode, card(), seed));
      }
      D.slots.forEach((sl, i) => {
        const box = h(`<section class="slot"><h3><span>${esc(sl.label)}</span></h3><div class="picks"></div></section>`);
        const bestR = Math.max(...sl.opts.map((id) => draftRating(S.byId.get(id))));
        sl.opts.forEach((id) => {
          const p = S.byId.get(id);
          const r = draftRating(p);
          const b = h(`<button class="pick ${state.picks[i] === id ? "on" : ""} ${state.done && r === bestR ? "best" : ""}"><span>${flagOf(p.nat)}</span><b>${esc(p.n)}</b><span class="price">${fmt(p.pv)}</span>${state.done ? `<span class="rating">${r} pts</span>` : ""}</button>`);
          b.onclick = () => { if (state.done) { openProfile(id); return; } state.picks[i] = state.picks[i] === id ? null : id; save(); draw(); };
          box.querySelector(".picks").append(b);
        });
        app.append(box);
      });
      if (!state.done) {
        const full = state.picks.every((x) => x);
        const act = h(`<div class="actions"></div>`);
        const sb = button(full ? (left < 0 ? "Over budget" : "Confirm my XI") : `Pick ${state.picks.filter((x) => !x).length} more`, I.flag, "primary", submit);
        sb.disabled = !full || left < 0;
        act.append(sb);
        if (mode === "practice") act.append(button("New draft", I.shuffle, "", () => nextPractice("draft")));
        app.append(act);
      } else if (mode === "practice") { const a = h(`<div class="actions"></div>`); a.append(button("New draft", I.shuffle, "", () => nextPractice("draft"))); app.append(a); }
      app.append(footer());
    }
    draw();
  },
};

/* ================= SPEED TOP 10 (endless) ================= */
const SPEED_SECONDS = 60;
GAMES.speed = {
  title: "Speed Top 10", color: "var(--g-speed)", icon: I.bolt, desc: "60 seconds. Name as many of a top 10 as you can.",
  howto: ["A top 10 list and a 60-second clock.", "Name as many players on the list as you can. Wrong answers cost nothing but time.", "Name 8 or more for the Speedster badge."],
  status: () => `<span class="res part">Best ${store.data.best.speed || 0}</span>`,
  render() {
    if (GAMES.speed.run && GAMES.speed.run.started && !GAMES.speed.run.over && !window._gameTimer) GAMES.speed.run = null; // left mid-run
    const lists = S.top10.lists;
    const easy = lists.map((l, i) => [l, i]).filter(([l]) => (l.d ?? 1) === 1).map(([, i]) => i);
    const run = GAMES.speed.run || (GAMES.speed.run = { idx: easy[rand(easy.length)], found: [], started: false, over: false, left: SPEED_SECONDS });
    const L = lists[run.idx];
    const ids = new Set(L.answers.map((a) => a.id));
    function finish() {
      run.over = true;
      clearInterval(window._gameTimer);
      window._gameTimer = null;
      const n = run.found.length;
      if (n > (store.data.best.speed || 0)) store.data.best.speed = n;
      store.save();
      if (n >= 8) award("speedster");
      if (window.ONLINE) { window.ONLINE.submit("speed", dayNumber(), n * 10, n >= 8, n); window.ONLINE.track("finish", "speed"); }
      draw();
    }
    function start() {
      run.started = true;
      const t0 = Date.now();
      window._gameTimer = setInterval(() => {
        run.left = Math.max(0, SPEED_SECONDS - Math.floor((Date.now() - t0) / 1000));
        const t = $(".timer");
        if (t) {
          $("b", t).textContent = run.left;
          $(".fg", t).style.strokeDashoffset = String(226 * (1 - run.left / SPEED_SECONDS));
          t.classList.toggle("low", run.left <= 10);
        }
        if (run.left <= 0) finish();
      }, 250);
      draw();
      $(".search input")?.focus();
    }
    function guess(p) {
      if (run.over) return;
      if (run.found.includes(p.id)) return;
      if (ids.has(p.id)) { run.found.push(p.id); toast(`${p.n}`, "good", 900); if (run.found.length === 10) finish(); else draw(); }
      else toast(`Not on the list`, "bad", 900);
    }
    function draw() {
      app.innerHTML = "";
      app.append(question("Speed Top 10", "var(--g-speed)", L.title, `${L.sub}. Best: ${store.data.best.speed || 0}.`, "endless"));
      app.append(h(`<div class="timer ${run.left <= 10 ? "low" : ""}"><svg viewBox="0 0 84 84"><circle class="bg" cx="42" cy="42" r="36"/><circle class="fg" cx="42" cy="42" r="36" stroke-dasharray="226" style="stroke-dashoffset:${226 * (1 - run.left / SPEED_SECONDS)}"/></svg><b>${run.left}</b></div>`));
      if (run.over) {
        const n = run.found.length;
        app.append(finalBanner(n >= 8, n, 10, n === 10 ? "Clean sweep" : n >= 8 ? "Lightning quick" : "Time's up", `You named ${n} in ${SPEED_SECONDS} seconds.`));
        const act = resultActions("speed", "endless", { title: L.title, score: `${n}/10`, scoreText: `${n}/10 in 60s`, squares: L.answers.map((a) => (run.found.includes(a.id) ? "g" : "x")), cols: 10, sub: "60 seconds on the clock",
          text: `Football Legacy, Speed Top 10\n${L.title}\nI named ${n}/10 in 60 seconds\n${SITE_URL}` }, null);
        act.append(button("Play again", I.shuffle, "", () => { GAMES.speed.run = null; GAMES.speed.render(); }));
        app.append(act);
      } else if (!run.started) {
        const a = h(`<div class="actions" style="justify-content:center"></div>`);
        a.append(button("Start the clock", I.bolt, "primary big", start));
        app.append(a);
      } else app.append(searchBox({ placeholder: "Quick, type a name", onPick: guess }));
      if (run.started) {
        const ol = h(`<ol class="table"></ol>`);
        for (const a of L.answers) {
          const p = S.byId.get(a.id);
          const got = run.found.includes(a.id);
          const show = got || run.over;
          ol.append(h(`<li class="${got ? "found" : run.over ? "missed" : ""}"><span class="pos">${a.rank}</span><span class="who">${show ? `<span>${flagOf(p.nat)}</span><span>${esc(p.n)}</span>` : `<span class="empty"></span>`}</span><span class="val">${show && a.value != null ? esc(a.value) : ""}</span></li>`));
        }
        app.append(ol);
      }
      app.append(footer());
    }
    draw();
  },
};

/* ================= WEEKLY CHALLENGE ================= */
GAMES.weekly = {
  title: "Weekly challenge", color: "var(--g-weekly)", icon: I.star, desc: "One hard Top 10 all week, with its own leaderboard and a 30-coin prize.",
  howto: ["One hard Top 10 list for the whole week, the same for everyone.", "Same rules as Top 10: three cards and you're out.", "Win it for 30 coins. Your score counts on this week's leaderboard."],
  status: () => {
    const st = store.daily("weekly", weekNumber());
    if (!st) return `<span class="res play">Play</span>`;
    if (!st.done) return `<span class="res part">Resume</span>`;
    return `<span class="res ${st.won ? "won" : "lost"}">${st.found.length}/10</span>`;
  },
  render() { GAMES.top10.render("weekly"); },
};
