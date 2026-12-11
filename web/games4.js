/* Football Legacy: Spectrum, a challenge between friends.
   The setter sees a hidden arrow on a half-circle between two opposites (for example Great player
   and Bad player), names a footballer who fits that spot, five times. A friend opens the link, sees
   the five footballers and moves the arrow to where they think it was. The database keeps the
   arrows secret until the friend has answered, and works out the score. */
"use strict";

const SPECTRUMS = [
  ["Great player", "Bad player"], ["Loved by fans", "Hated by fans"], ["Underrated", "Overrated"],
  ["Defensive", "Attacking"], ["One-club legend", "Journeyman"], ["Calm", "Hot-headed"],
  ["Fast", "Slow"], ["Team player", "Selfish"], ["Big-game player", "Disappears in big games"],
  ["Worth every cent", "Waste of money"], ["Technical", "Physical"], ["Legend", "Forgotten"],
  ["Leader", "Follower"], ["Clinical finisher", "Wasteful"], ["Peaked early", "Late bloomer"],
  ["Fan favourite", "Villain"], ["Elegant", "Scrappy"], ["Loyal", "Mercenary"],
  ["Would start for my team", "Wouldn't make my bench"], ["Better for club", "Better for country"],
];
const SPECTRUM_ROUNDS = 5;
/** Points by how far the guess is from the arrow: within 3° 100, within 8° 60, within 15° 30. */
const spectrumPoints = (diff) => (diff <= 3 ? 100 : diff <= 8 ? 60 : diff <= 15 ? 30 : 0);

/* ---------- database calls (guests and signed-in players alike) ---------- */
async function specApi(path, opts = {}) {
  const cfg = window.FB_CONFIG || {};
  if (!cfg.supabaseUrl) throw new Error("offline");
  const auth = ACCOUNT.user() ? await ACCOUNT.token() : null;
  const r = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: cfg.supabaseKey, "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...(opts.headers || {}) },
  });
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) { /* plain text */ } throw new Error(m || `Error ${r.status}`); }
  return t ? JSON.parse(t) : null;
}
const specRpc = (fn, args) => specApi(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });

/* ---------- the half-circle ---------- */
/** 0° is the left end (first label), 180° the right end (second label), 90° straight up. */
function arcPoint(deg, r, cx = 150, cy = 160) {
  const a = Math.PI - (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
}
function arcPath(from, to, r) {
  const [x1, y1] = arcPoint(Math.max(0, from), r), [x2, y2] = arcPoint(Math.min(180, to), r);
  return `M150 160 L${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}
/**
 * Draws the dial. opts: target (the secret arrow, with its scoring bands), guess (the player's arrow),
 * labels [left, right], draggable (lets the player move the guess), onChange(deg).
 */
function spectrumDial(opts) {
  const { labels } = opts;
  const el = h(`<div class="dial"><div class="dial-labels"><span>${esc(labels[0])}</span><span>${esc(labels[1])}</span></div>
    <svg viewBox="0 0 300 172" role="img" aria-label="Scale from ${esc(labels[0])} to ${esc(labels[1])}"></svg>
    ${opts.draggable ? `<label class="dial-range"><span class="sr">Move the arrow</span><input type="range" min="0" max="180" step="1" value="${opts.guess ?? 90}"></label>` : ""}</div>`);
  const svg = $("svg", el);
  const draw = () => {
    let s = `<path d="${arcPath(0, 180, 140)}" class="dial-bg"/>`;
    for (let d = 0; d <= 180; d += 15) {
      const [a, b] = [arcPoint(d, 140), arcPoint(d, d % 45 ? 132 : 126)];
      s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="dial-tick"/>`;
    }
    if (opts.target != null) {
      const t = opts.target;
      s += `<path d="${arcPath(t - 15, t + 15, 140)}" class="band b30"/><path d="${arcPath(t - 8, t + 8, 140)}" class="band b60"/><path d="${arcPath(t - 3, t + 3, 140)}" class="band b100"/>`;
      const [x, y] = arcPoint(t, 146);
      s += `<line x1="150" y1="160" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="needle target"/>`;
    }
    if (opts.guess != null) {
      const [x, y] = arcPoint(opts.guess, 128);
      s += `<line x1="150" y1="160" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="needle guess"/>`;
    }
    s += `<circle cx="150" cy="160" r="9" class="hub"/>`;
    svg.innerHTML = s;
  };
  draw();
  if (opts.draggable) {
    const range = $("input", el);
    const set = (deg) => {
      opts.guess = Math.max(0, Math.min(180, Math.round(deg)));
      range.value = opts.guess;
      draw();
      if (opts.onChange) opts.onChange(opts.guess);
    };
    range.oninput = () => set(+range.value);
    const fromPointer = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 300 - 150, y = 160 - ((e.clientY - r.top) / r.height) * 172;
      set(180 - (Math.atan2(Math.max(y, 0), x) * 180) / Math.PI);
    };
    let dragging = false;
    svg.addEventListener("pointerdown", (e) => { dragging = true; svg.setPointerCapture(e.pointerId); fromPointer(e); });
    svg.addEventListener("pointermove", (e) => { if (dragging) fromPointer(e); });
    svg.addEventListener("pointerup", () => (dragging = false));
    svg.style.touchAction = "none";
  }
  return el;
}

function playerCard(id) {
  const p = S.byId.get(id);
  if (!p) return h(`<div class="spec-player"><b>Unknown player</b></div>`);
  const pos = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" }[p.pos] || "";
  const clubs = (p.cl || []).slice(-2).map((c) => clubName(c[0])).join(", ");
  const el = h(`<button class="spec-player" type="button"><span class="avatar">${esc(p.n.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</span>
    <span><b>${esc(p.n)}</b><small>${flagOf(p.nat)} ${esc(countryName(p.nat))}, ${esc(pos)}${p.by ? `, born ${p.by}` : ""}${clubs ? `. ${esc(clubs)}` : ""}</small></span></button>`);
  el.onclick = () => openProfile(id);
  return el;
}

/* ================= SPECTRUM ================= */
GAMES.spectrum = {
  title: "Spectrum", color: "var(--g-spectrum)", icon: I.dial,
  desc: "Challenge a friend: name players for a hidden arrow, then see how well they read you.",
  howto: ["Each round shows a scale between two opposites, like Great player and Bad player, and a secret arrow somewhere on it.",
    "Name a footballer who fits exactly where the arrow points. After five rounds you get a link for a friend.",
    "Your friend sees your five players and moves the arrow to where they think it was. Within 3° scores 100, within 8° 60, within 15° 30."],
  render(mode, parts) {
    const arg = parts[1] || "";
    if (!(window.FB_CONFIG || {}).supabaseUrl) { app.innerHTML = `<div class="loading">Spectrum needs an internet connection.</div>`; return; }
    if (arg === "new") return spectrumSetter(new URLSearchParams(location.hash.split("?")[1] || "").get("re"));
    if (/^[A-Z0-9]{6}$/.test(arg)) return spectrumOpen(arg);
    spectrumHome();
  },
};
const mySpectrums = () => (store.data.spectrum = store.data.spectrum || {});

function spectrumHome() {
  app.innerHTML = "";
  app.append(h(`<section class="question" style="--game:var(--g-spectrum)"><div class="kicker">Spectrum, with friends</div><h1>How well do your friends read you?</h1>
    <p>Name five footballers for five secret arrows. Send the link, and see who gets closest.</p></section>`));
  const act = h(`<div class="actions left"></div>`);
  act.append(button("Set a challenge", I.dial, "primary big", () => (location.hash = "#/spectrum/new")));
  app.append(act);
  const mine = Object.entries(mySpectrums()).sort((a, b) => b[1].at - a[1].at).slice(0, 10);
  if (mine.length) {
    app.append(h(`<h3 class="section">Your challenges</h3>`));
    const list = h(`<div class="spec-list"></div>`);
    for (const [code, g] of mine) list.append(h(`<a class="tile-link" href="#/spectrum/${code}">${I.dial}<b>${g.mine ? "You set" : `From ${esc(g.from || "a friend")}`}</b><span>${new Date(g.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, code ${code}</span></a>`));
    app.append(list);
  }
  app.append(footer());
}

/* ---------- setter ---------- */
function spectrumSetter(rematchOf) {
  const used = new Set();
  const rounds = [];
  const newRound = () => {
    let i;
    do i = rand(SPECTRUMS.length); while (used.has(i) && used.size < SPECTRUMS.length);
    used.add(i);
    return { cat: i, target: 8 + rand(165), player: null };
  };
  let cur = newRound(), rerolls = 2;
  const draw = () => {
    app.innerHTML = "";
    const n = rounds.length + 1;
    const [a, b] = SPECTRUMS[cur.cat];
    app.append(h(`<section class="question" style="--game:var(--g-spectrum)"><div class="kicker">Spectrum, round ${n} of ${SPECTRUM_ROUNDS}</div><h1>${esc(a)} or ${esc(b)}?</h1>
      <p>Only you can see the arrow. Name a footballer who fits exactly where it points.</p></section>`));
    app.append(h(`<div class="dots spec-dots">${Array.from({ length: SPECTRUM_ROUNDS }, (_, i) => `<i class="${i < rounds.length ? "done" : i === rounds.length ? "on" : ""}"></i>`).join("")}</div>`));
    app.append(spectrumDial({ labels: [a, b], target: cur.target }));
    const chosen = h(`<div class="spec-chosen"></div>`);
    const go = button(n < SPECTRUM_ROUNDS ? "Next round" : "Create the challenge", I.check, "primary", () => {
      if (!cur.player) return toast("Pick a footballer first");
      rounds.push(cur);
      if (rounds.length < SPECTRUM_ROUNDS) { cur = newRound(); draw(); } else create();
    });
    go.disabled = !cur.player;
    const showChosen = () => {
      chosen.innerHTML = "";
      if (cur.player) { chosen.append(playerCard(cur.player)); go.disabled = false; }
    };
    app.append(searchBox({ placeholder: "Name a footballer", onPick: (p) => { cur.player = p.id; showChosen(); } }));
    app.append(chosen);
    showChosen();
    const act = h(`<div class="actions"></div>`);
    act.append(go);
    if (rerolls > 0) act.append(button(`New scale (${rerolls} left)`, I.shuffle, "quiet", () => { rerolls--; cur = newRound(); draw(); }));
    app.append(act);
    app.append(footer());
  };
  async function create() {
    app.innerHTML = skeletonPage();
    try {
      const code = await specRpc("spectrum_create", { p_device: store.data.device, p_rounds: rounds.map((r) => ({ cat: r.cat, target: r.target, player: r.player })), p_rematch_of: rematchOf || null });
      mySpectrums()[code] = { mine: true, at: Date.now(), rounds: rounds.map((r) => ({ ...r })) };
      store.save();
      location.hash = `#/spectrum/${code}`;
    } catch (e) {
      app.innerHTML = "";
      app.append(h(`<div class="statblock"><h2>Couldn't create the challenge</h2><p class="note">Check your connection and try again. Your five players are kept.</p></div>`));
      const act = h(`<div class="actions left"></div>`);
      act.append(button("Try again", I.shuffle, "primary", create));
      app.append(act);
    }
  }
  draw();
}

/* ---------- opening a challenge: setter sees results, friend plays ---------- */
async function spectrumOpen(code) {
  app.innerHTML = skeletonPage();
  const mine = mySpectrums()[code];
  if (mine && mine.mine) return spectrumResults(code, mine);
  let game, results;
  try {
    [game, results] = await Promise.all([specRpc("spectrum_get", { p_code: code }), specApi(`spectrum_results?code=eq.${code}&select=device,nick,guesses,scores,total,created_at&order=total.desc`)]);
  } catch (e) { app.innerHTML = `<div class="loading">Couldn't open this challenge. Check the link and your connection.</div>`; return; }
  if (!game) { app.innerHTML = `<div class="loading">No challenge with code ${esc(code)}. Check the link.</div>`; return; }
  const me = (results || []).find((r) => r.device === playerKey());
  if (me) return spectrumReveal(code, game, me, results);
  if (game.device === playerKey()) return spectrumResults(code, { rounds: null });
  spectrumGuess(code, game);
}

function spectrumGuess(code, game) {
  const guesses = [];
  let cur = 90;
  const draw = () => {
    app.innerHTML = "";
    const i = guesses.length, R = game.rounds[i];
    const [a, b] = SPECTRUMS[R.cat] || ["?", "?"];
    app.append(h(`<section class="question" style="--game:var(--g-spectrum)"><div class="kicker">${esc(game.nick)}'s Spectrum, round ${i + 1} of ${game.rounds.length}</div><h1>${esc(a)} or ${esc(b)}?</h1>
      <p>${esc(game.nick)} picked this player for a secret spot on the scale. Move the arrow to where you think it was.</p></section>`));
    app.append(h(`<div class="dots spec-dots">${game.rounds.map((_, k) => `<i class="${k < i ? "done" : k === i ? "on" : ""}"></i>`).join("")}</div>`));
    app.append(playerCard(R.player));
    const dial = spectrumDial({ labels: [a, b], guess: cur, draggable: true, onChange: (d) => (cur = d) });
    app.append(dial);
    const act = h(`<div class="actions"></div>`);
    act.append(button(i < game.rounds.length - 1 ? "Lock in" : "Lock in and see my score", I.check, "primary", async () => {
      guesses.push(cur);
      cur = 90;
      if (guesses.length < game.rounds.length) return draw();
      app.innerHTML = skeletonPage();
      try {
        const res = await specRpc("spectrum_submit", { p_code: code, p_device: store.data.device, p_guesses: guesses });
        mySpectrums()[code] = { mine: false, from: game.nick, at: Date.now() };
        store.save();
        const all = await specApi(`spectrum_results?code=eq.${code}&select=device,nick,guesses,scores,total,created_at&order=total.desc`).catch(() => []);
        spectrumReveal(code, game, { ...res, nick: playerNick(), device: playerKey() }, all, res.targets);
      } catch (e) {
        guesses.pop();
        toast("Couldn't send your answers. Check your connection and try again.", "bad", 3500);
        draw();
      }
    }));
    app.append(act);
    app.append(footer());
  };
  draw();
}

/** Friend's view after answering: each round's arrow against their guess, and the table. */
async function spectrumReveal(code, game, me, results, targets) {
  if (!targets) { try { targets = (await specRpc("spectrum_targets", { p_code: code, p_device: store.data.device })) || []; } catch (e) { targets = []; } }
  app.innerHTML = "";
  const total = me.total ?? 0;
  app.append(finalBanner(total >= 300, total, 500, total >= 400 ? "Mind reader" : total >= 250 ? "On the same wavelength" : "Not quite in tune", `Your score against ${game.nick}'s Spectrum.`));
  game.rounds.forEach((R, i) => {
    const [a, b] = SPECTRUMS[R.cat] || ["?", "?"];
    const g = (me.guesses || [])[i], t = targets[i];
    const pts = (me.scores || [])[i] ?? (t != null && g != null ? spectrumPoints(Math.abs(t - g)) : 0);
    const box = h(`<section class="statblock spec-round"><h2>Round ${i + 1}: ${esc(a)} or ${esc(b)}? <span class="pill ${pts ? "" : "bad"}">${pts} pts</span></h2></section>`);
    box.append(playerCard(R.player));
    box.append(spectrumDial({ labels: [a, b], target: t, guess: g }));
    if (t != null && g != null) box.append(h(`<p class="note">The arrow was at ${t}°, you said ${g}° (${Math.abs(t - g)}° away).</p>`));
    app.append(box);
  });
  app.append(spectrumTable(results));
  const act = h(`<div class="actions"></div>`);
  act.append(button(`Rematch: set one for ${game.nick}`, I.dial, "primary", () => (location.hash = `#/spectrum/new?re=${code}`)));
  act.append(button("Share my score", I.share, "", () => share(`Football Legacy, Spectrum\nI scored ${total}/500 reading ${game.nick}'s mind. Your turn: ${SITE_URL}#/spectrum/${code}`)));
  app.append(act);
  app.append(footer());
}

function spectrumTable(results) {
  if (!results || !results.length) return h(`<div></div>`);
  return h(`<section class="statblock"><h2>Everyone who played</h2><ol class="lboard">${results.map((r, i) => `<li class="${r.device === playerKey() ? "me" : ""}"><span class="pos">${i + 1}</span><span class="who">${esc(r.nick)}</span><b>${r.total}</b></li>`).join("")}</ol></section>`);
}

/** Send the challenge straight to a friend's nickname: they get a notification (app, email or next visit). */
function spectrumSendBox(code, results) {
  const known = [...new Set([...(store.data.specFriends || []), ...((results || []).map((r) => r.nick))])].filter((n) => !/^guest/i.test(n)).slice(0, 8);
  const el = h(`<section class="statblock"><h2>Send it to a friend</h2><p class="note">Type a friend's nickname. They'll get a notification in the app, an email if they have an account, or a message next time they open the game. Nicknames only work for players who have signed in.</p>
    <form class="authform sendform"><label class="field"><span>Friend's nickname</span><input type="text" maxlength="16" required placeholder="Nickname" list="spec-friends"></label>
    <datalist id="spec-friends">${known.map((n) => `<option value="${esc(n)}">`).join("")}</datalist><button class="btn primary" type="submit"><span>Send</span></button></form></section>`);
  $("form", el).onsubmit = async (e) => {
    e.preventDefault();
    const input = $("input", el), nick = input.value.trim();
    if (!nick) return;
    try {
      const ok = await specRpc("spectrum_send", { p_code: code, p_device: store.data.device, p_nick: nick });
      if (!ok) return toast(`No signed-in player called "${nick}". Share the link instead.`, "bad", 3500);
      store.data.specFriends = [nick, ...(store.data.specFriends || []).filter((x) => x.toLowerCase() !== nick.toLowerCase())].slice(0, 12);
      store.save();
      input.value = "";
      toast(`Sent to ${nick}`, "good");
    } catch (err) { toast("Couldn't send it. Check your connection and try again.", "bad"); }
  };
  return el;
}
/** Setter's view: the link to share, and friends' scores as they come in (updates by itself). */
function spectrumResults(code, mine) {
  const url = `${SITE_URL}#/spectrum/${code}`;
  let timer = null, last = null;
  const load = async () => {
    let results = [], rematch = null;
    try {
      [results, rematch] = await Promise.all([
        specApi(`spectrum_results?code=eq.${code}&select=device,nick,guesses,scores,total,created_at&order=total.desc`),
        specRpc("spectrum_rematch", { p_code: code }),
      ]);
    } catch (e) { /* offline: try again on the next tick */ }
    if (!location.hash.startsWith(`#/spectrum/${code}`)) { clearInterval(timer); return; }
    const sig = JSON.stringify([results && results.map((r) => r.device + r.total), rematch && rematch.code]);
    if (sig === last) return; // nothing new: don't redraw (keeps your scroll position)
    last = sig;
    app.innerHTML = "";
    app.append(h(`<section class="question" style="--game:var(--g-spectrum)"><div class="kicker">Your Spectrum, code ${code}</div><h1>Send it to your friends</h1>
      <p>They'll see your five players and try to find your arrows. Scores appear here as they finish.</p></section>`));
    const act = h(`<div class="actions"></div>`);
    act.append(button("Share the challenge", I.share, "primary", () => share(`Football Legacy, Spectrum: how well do you know my football brain? Find my five arrows.\n${url}`)));
    act.append(button("Copy link", I.copy || I.share, "", () => { navigator.clipboard && navigator.clipboard.writeText(url).then(() => toast("Link copied", "good")); }));
    app.append(act);
    if (rematch && rematch.code) app.append(h(`<a class="banner identity" href="#/spectrum/${esc(rematch.code)}">${I.dial}<span><b>${esc(rematch.nick)}</b> set you a rematch. Tap to play it.</span></a>`));
    app.append(spectrumSendBox(code, results));
    if (results && results.length) {
      app.append(spectrumTable(results));
      if (mine && mine.rounds) {
        mine.rounds.forEach((R, i) => {
          const [a, b] = SPECTRUMS[R.cat];
          const box = h(`<section class="statblock spec-round"><h2>Round ${i + 1}: ${esc(a)} or ${esc(b)}?</h2></section>`);
          box.append(playerCard(R.player));
          box.append(spectrumDial({ labels: [a, b], target: R.target }));
          box.append(h(`<p class="note">Your arrow: ${R.target}°. ${results.map((r) => `${esc(r.nick)} ${r.guesses[i]}° (${r.scores[i]} pts)`).join(", ")}</p>`));
          app.append(box);
        });
      }
    } else app.append(h(`<div class="statblock"><h2>No answers yet</h2><p class="note">This page updates by itself when a friend finishes.</p></div>`));
    app.append(footer());
  };
  load();
  timer = setInterval(load, 8000);
  window._gameTimer = timer;
}
