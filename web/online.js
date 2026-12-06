/* Football Legacy online: daily and weekly leaderboards, head-to-head rooms (Supabase REST). */
"use strict";

(function () {
  const cfg = window.FB_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const headers = { apikey: cfg.supabaseKey, "Content-Type": "application/json" };

  async function api(path, opts = {}) {
    const r = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
    if (!r.ok && r.status !== 409) throw new Error(`${r.status}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  const nick = () => store.data.nick;
  const device = () => store.data.device;

  /* ---------- scores ---------- */
  const pendingKey = "football-brain:pending";
  function queue(row) {
    let q = [];
    try { q = JSON.parse(localStorage.getItem(pendingKey)) || []; } catch (e) { /* ignore */ }
    q.push(row);
    try { localStorage.setItem(pendingKey, JSON.stringify(q.slice(-50))); } catch (e) { /* ignore */ }
  }
  async function flush() {
    if (!enabled || !nick()) return;
    let q = [];
    try { q = JSON.parse(localStorage.getItem(pendingKey)) || []; } catch (e) { return; }
    if (!q.length) return;
    const left = [];
    for (const row of q) {
      try { await api("scores", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...row, nick: nick() }) }); }
      catch (e) { if (!/^4/.test(e.message)) left.push(row); } // keep for retry only when offline or the server failed
    }
    try { localStorage.setItem(pendingKey, JSON.stringify(left)); } catch (e) { /* ignore */ }
  }
  function submit(game, day, pts, won, raw) {
    if (!enabled) return;
    queue({ game, day, pts: Math.max(0, Math.min(100, Math.round(pts))), won: !!won, raw: raw ?? null, device: device() });
    flush();
  }

  /* ---------- nickname prompt ---------- */
  function nickForm(onDone) {
    const el = h(`<form class="statblock nickform"><h2>Pick a nickname</h2><p class="note">It's shown on leaderboards and in head-to-heads. No account needed.</p>
      <label class="field"><input type="text" maxlength="16" required placeholder="e.g. SooForce" value="${esc(nick() || "")}"></label>
      <button class="btn primary" type="submit"><span>Save nickname</span></button></form>`);
    el.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = cleanNick($("input", el).value);
      if (!v) return;
      store.data.nick = v;
      store.save();
      flush();
      onDone();
    });
    return el;
  }
  function offline(msg) {
    return h(`<div class="statblock"><h2>Can't reach the leaderboard</h2><p class="note">${esc(msg)}</p></div>`);
  }

  /* ---------- leaderboard ---------- */
  async function renderBoard(tab) {
    app.innerHTML = "";
    app.append(h(`<h1 class="page-title">Leaderboard</h1>`));
    app.append(h(`<p class="note">Points from every daily puzzle (up to 100 each), the weekly challenge, and your best Higher or Lower and Speed runs of the day. Scores count once you have a nickname.</p>`));
    if (!nick()) app.append(nickForm(() => renderBoard(tab)));
    const seg = h(`<div class="seg" style="margin-top:14px"><button data-t="today" class="${tab === "today" ? "on" : ""}">Today</button><button data-t="week" class="${tab === "week" ? "on" : ""}">This week</button></div>`);
    seg.onclick = (e) => { const b = e.target.closest("button"); if (b) renderBoard(b.dataset.t); };
    app.append(seg);
    const list = h(`<ol class="table lboard">${Array.from({ length: 6 }, () => `<li class="skel-li"><div class="skel skel-row"></div></li>`).join("")}</ol>`);
    app.append(list);
    app.append(footer());
    const day = dayNumber();
    try {
      await flush();
      const from = tab === "today" ? day : day - 6;
      const rows = await api(`daily_board?select=device,nick,total,games,day&day=gte.${from}&day=lte.${day}&order=total.desc&limit=2000`);
      const agg = new Map();
      for (const r of rows || []) {
        const a = agg.get(r.device) || { nick: r.nick, total: 0, games: 0 };
        a.total += r.total; a.games += r.games; a.nick = r.nick;
        agg.set(r.device, a);
      }
      const sorted = [...agg.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 100);
      list.innerHTML = sorted.length ? "" : `<li><span class="pos"></span><span class="who muted">No scores yet. Finish a daily puzzle to get on the board.</span><span></span></li>`;
      let rank = 0, prev = null;
      sorted.forEach(([dev, a], i) => {
        if (a.total !== prev) { rank = i + 1; prev = a.total; }
        list.append(h(`<li class="${dev === device() ? "found" : ""}"><span class="pos">${rank}</span><span class="who"><span>${esc(a.nick)}</span><span class="muted small">${plural(a.games, "puzzle")}</span></span><span class="val">${a.total}</span></li>`));
      });
    } catch (e) {
      list.replaceWith(offline("Check your connection and try again. If you've only just set the game up, the database tables may not exist yet."));
    }
  }

  /* ---------- head-to-head ---------- */
  const H2H_GAMES = ["top10", "lineup", "hotcold", "career", "grid", "whoami", "transfer", "kits", "draft"];
  function pickPuzzle(game) {
    if (game === "top10") { const ok = S.top10.lists.map((l, i) => [l, i]).filter(([l]) => (l.d ?? 1) <= 2); return ok[rand(ok.length)][1]; }
    if (game === "lineup") { const ok = S.lineups.lineups.map((l, i) => [l, i]).filter(([l]) => l.d <= 2); return ok[rand(ok.length)][1]; }
    if (game === "grid") { const ok = S.grids.grids.map((g, i) => [g, i]).filter(([g]) => g.d <= 2); return ok[rand(ok.length)][1]; }
    if (game === "career") { const pool = careerPool(2); return pool[rand(pool.length)]; }
    if (game === "transfer") { const pool = S.extraLoaded ? trailPool(2) : []; return pool.length ? pool[rand(pool.length)] : secretPool(2)[0]; }
    if (game === "kits" || game === "draft") return 1 + rand(100000);
    const pool = secretPool(2);
    return pool[rand(pool.length)];
  }
  const code4 = () => Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[rand(24)]).join("");

  function renderLobby() {
    app.innerHTML = "";
    app.append(h(`<h1 class="page-title">Head-to-head</h1>`));
    app.append(h(`<p class="note">Start a room, send the link, and you both play the same puzzle. Results appear live for everyone in the room.</p>`));
    if (!nick()) { app.append(nickForm(renderLobby)); app.append(footer()); return; }
    app.append(h(`<h3 class="section">Start a room</h3>`));
    const grid = h(`<div class="tiles"></div>`);
    for (const g of H2H_GAMES) {
      const b = h(`<button class="tile-link" style="--game:${GAMES[g].color}"><span class="ico-sm">${GAMES[g].icon}</span><b>${esc(GAMES[g].title)}</b></button>`);
      b.onclick = async () => {
        b.disabled = true;
        try {
          let code = code4();
          const puzzle = String(pickPuzzle(g));
          for (let i = 0; i < 3; i++) {
            const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rooms`, { method: "POST", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify({ code, game: g, puzzle, host: nick() }) });
            if (res.ok) break;
            if (res.status !== 409) throw new Error(res.status);
            code = code4();
          }
          location.hash = `#/h2h/${code}`;
        } catch (e) { toast("Couldn't create the room. Check your connection.", "bad"); b.disabled = false; }
      };
      grid.append(b);
    }
    app.append(grid);
    app.append(h(`<h3 class="section">Join with a code</h3>`));
    const form = h(`<form class="joinform"><input type="text" maxlength="4" placeholder="ABCD" autocapitalize="characters"><button class="btn primary" type="submit"><span>Join</span></button></form>`);
    form.onsubmit = (e) => { e.preventDefault(); const v = $("input", form).value.trim().toUpperCase(); if (/^[A-Z]{4}$/.test(v)) location.hash = `#/h2h/${v}`; else toast("Codes are 4 letters"); };
    app.append(form);
    app.append(footer());
  }

  let poll = null;
  async function renderRoom(code) {
    clearInterval(poll);
    app.innerHTML = skeletonPage();
    let room;
    try { room = (await api(`rooms?code=eq.${code}&select=*`))[0]; } catch (e) { app.innerHTML = ""; app.append(offline("Check your connection and try again.")); return; }
    if (!room) { app.innerHTML = ""; app.append(h(`<div class="statblock"><h2>Room ${esc(code)} not found</h2><p class="note">Check the code with your friend.</p></div>`)); return; }
    const g = GAMES[room.game];
    const playUrl = `#/${room.game}/practice?p=${encodeURIComponent(room.puzzle)}&s=-&n=${encodeURIComponent(room.host)}&room=${code}`;
    const link = `${SITE_URL}#/h2h/${code}`;
    app.innerHTML = "";
    app.append(h(`<header class="question" style="--game:${g.color}"><div class="kicker">Head-to-head, room ${esc(code)}</div><h1>${esc(g.title)}</h1><p>Started by ${esc(room.host)}. Everyone in the room gets the same puzzle.</p></header>`));
    if (!nick()) { app.append(nickForm(() => renderRoom(code))); return; }
    const act = h(`<div class="actions" style="margin-top:0"></div>`);
    act.append(button("Play the puzzle", g.icon, "primary", () => { location.hash = playUrl; }));
    act.append(button("Invite a friend", I.share, "", () => share(`Head-to-head on Football Legacy: ${g.title}, room ${code}. Same puzzle, let's see who wins.\n${link}`)));
    app.append(act);
    app.append(h(`<div class="label">Results, updating live</div>`));
    const list = h(`<ol class="table lboard"></ol>`);
    app.append(list);
    app.append(footer());
    async function refresh() {
      if (!document.body.contains(list)) return clearInterval(poll);
      try {
        const rows = await api(`room_results?code=eq.${code}&select=nick,pts,device,created_at&order=pts.desc,created_at.asc`);
        list.innerHTML = rows.length ? "" : `<li><span class="pos"></span><span class="who muted">Waiting for the first result…</span><span></span></li>`;
        rows.forEach((r, i) => list.append(h(`<li class="${r.device === device() ? "found" : ""}"><span class="pos">${i + 1}</span><span class="who"><span>${esc(r.nick)}</span></span><span class="val">${r.pts}</span></li>`)));
        if (rows.length >= 2 && rows[0].device === device() && rows[0].pts > rows[1].pts) award("h2h_win");
      } catch (e) { /* keep last view */ }
    }
    refresh();
    poll = setInterval(refresh, 3000);
  }
  async function roomResult(code, pts) {
    if (!enabled || !nick()) return;
    try {
      await api("room_results", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ code, device: device(), nick: nick(), pts: Math.max(0, Math.min(100, Math.round(pts))) }) });
      toast("Result sent to the room", "good");
      setTimeout(() => { location.hash = `#/h2h/${code}`; }, 1600);
    } catch (e) { toast("Couldn't send your result to the room", "bad"); }
  }

  /* ---------- anonymous usage counts ---------- */
  const platform = () => (window.AndroidBridge ? "android" : "web");
  const sentOpens = new Set();
  function track(kind, game) {
    if (!enabled) return;
    if (kind === "start") {
      if (sentOpens.has(game)) return; // one open per game per session
      sentOpens.add(game);
    }
    fetch(`${cfg.supabaseUrl}/rest/v1/events`, {
      method: "POST",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ day: dayNumber(), kind, game: game || null, platform: platform(), device: device() }),
      keepalive: true,
    }).catch(() => {});
  }
  function trackVisit() {
    const d = dayNumber();
    if (store.data.lastVisit === d) return;
    store.data.lastVisit = d;
    store.save();
    track("visit");
  }

  /* ---------- usage dashboard (private link: #/usage) ---------- */
  async function renderUsage() {
    app.innerHTML = "";
    app.append(h(`<h1 class="page-title">How it's used</h1>`));
    app.append(h(`<p class="note">Anonymous counts from the website and the Android app. A player is one device; nothing personal is stored.</p>`));
    const body = h(`<div>${skeletonRows(5)}</div>`);
    app.append(body);
    app.append(footer());
    const today = dayNumber();
    try {
      const [daily, games] = await Promise.all([
        api(`usage_daily?select=*&day=gte.${today - 29}&order=day.asc`),
        api(`usage_games?select=*&day=gte.${today - 6}`),
      ]);
      body.innerHTML = "";
      const byDay = new Map((daily || []).map((r) => [r.day, r]));
      const t = byDay.get(today) || { visitors: 0, app_visitors: 0, opens: 0, finishes: 0 };
      const last7 = (daily || []).filter((r) => r.day > today - 7);
      const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
      body.append(h(`<section class="statblock"><h2>Today, matchday ${today}</h2><div class="statgrid">
        <div><b>${t.visitors}</b><span>Players</span></div><div><b>${t.app_visitors}</b><span>On the app</span></div>
        <div><b>${t.opens}</b><span>Games opened</span></div><div><b>${t.finishes}</b><span>Games finished</span></div></div></section>`));
      body.append(h(`<section class="statblock"><h2>Last 7 days</h2><div class="statgrid">
        <div><b>${sum(last7, "visitors")}</b><span>Player-days</span></div><div><b>${sum(last7, "app_visitors")}</b><span>On the app</span></div>
        <div><b>${sum(last7, "opens")}</b><span>Games opened</span></div><div><b>${sum(last7, "finishes")}</b><span>Games finished</span></div></div></section>`));

      // Players per day, last 30 days: one series, so one colour and no legend.
      const days = [];
      for (let d = Math.max(1, today - 29); d <= today; d++) days.push({ d, v: (byDay.get(d) || {}).visitors || 0 });
      const max = Math.max(1, ...days.map((x) => x.v));
      const chart = h(`<section class="statblock"><h2>Players per day</h2><p class="note" style="margin:-6px 0 10px">Up to the last 30 days. Tap a bar for the number.</p>
        <div class="ubars" style="grid-template-columns:repeat(${days.length},1fr)" role="img" aria-label="Players per day for the last 30 days, highest ${max}">
          ${days.map((x) => `<button class="ubar" style="--v:${x.v / max}" title="Matchday ${x.d}: ${x.v} ${x.v === 1 ? "player" : "players"}" aria-label="Matchday ${x.d}: ${x.v} players"><i></i></button>`).join("")}
        </div><div class="uaxis"><span>Matchday ${Math.max(1, today - 29)}</span><span>${max} max</span><span>Today</span></div><div class="utip" aria-live="polite"></div></section>`);
      const tip = $(".utip", chart);
      chart.addEventListener("click", (e) => { const b = e.target.closest(".ubar"); if (b) tip.textContent = b.title; });
      chart.addEventListener("mouseover", (e) => { const b = e.target.closest(".ubar"); if (b) tip.textContent = b.title; });
      body.append(chart);

      // Games, last 7 days, as a table (a few numbers per game read best as rows).
      const agg = new Map();
      for (const r of games || []) {
        const a = agg.get(r.game) || { opens: 0, finishes: 0, players: 0 };
        a.opens += r.opens; a.finishes += r.finishes; a.players += r.players;
        agg.set(r.game, a);
      }
      const rows = [...agg.entries()].filter(([g]) => GAMES[g]).sort((a, b) => b[1].players - a[1].players);
      body.append(h(`<section class="statblock"><h2>Games, last 7 days</h2>
        <table class="utable"><thead><tr><th>Game</th><th>Players</th><th>Opened</th><th>Finished</th></tr></thead><tbody>
        ${rows.length ? rows.map(([g, a]) => `<tr><td>${esc(GAMES[g].title)}</td><td>${a.players}</td><td>${a.opens}</td><td>${a.finishes}</td></tr>`).join("") : `<tr><td colspan="4" class="muted">No plays yet.</td></tr>`}
        </tbody></table><p class="note">Players are added up day by day. Opened counts once per game per visit; finished counts every completed puzzle, practice included, and every Higher or Lower run.</p></section>`));
    } catch (e) {
      body.innerHTML = "";
      body.append(offline("If you've only just added usage tracking, run the new part of supabase.sql in Supabase first."));
    }
  }

  /* ---------- live head-to-head progress ---------- */
  const lastLive = {};
  function live(code, pts) {
    if (!enabled || !nick()) return;
    const now = Date.now();
    if (lastLive[code] && now - lastLive[code].t < 1500 && lastLive[code].p === pts) return;
    lastLive[code] = { t: now, p: pts };
    fetch(`${cfg.supabaseUrl}/rest/v1/room_live`, { method: "POST", headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ code, device: device(), nick: nick(), pts: Math.max(0, Math.min(100, Math.round(pts))) }) }).catch(() => {});
  }
  let liveTimer = null;
  function liveStrip(code) {
    const el = h(`<div class="live"><span><span class="dot"></span>Live in room ${esc(code)}</span><span class="lv muted">Waiting for others…</span></div>`);
    async function poll() {
      if (!document.body.contains(el)) { clearInterval(liveTimer); return; }
      try {
        const [rows, done] = await Promise.all([
          api(`room_live?code=eq.${code}&select=nick,pts,device,created_at&order=created_at.desc&limit=200`),
          api(`room_results?code=eq.${code}&select=nick,pts,device`),
        ]);
        const latest = new Map();
        for (const r of rows || []) if (!latest.has(r.device)) latest.set(r.device, r);
        for (const r of done || []) latest.set(r.device, { ...r, finished: true });
        const others = [...latest.values()].filter((r) => r.device !== device());
        $(".lv", el).innerHTML = others.length ? others.map((r) => `${esc(r.nick)}: <b>${r.pts}</b>${r.finished ? " (finished)" : ""}`).join(" · ") : "Waiting for others…";
      } catch (e) { /* keep last */ }
    }
    clearInterval(liveTimer);
    poll();
    liveTimer = setInterval(poll, 4000);
    return el;
  }
  function stopTimers() { clearInterval(liveTimer); clearInterval(poll); }

  /* ---------- feedback ---------- */
  async function feedback(message, page) {
    if (!enabled) return false;
    try {
      await api("feedback", { method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ message: message.slice(0, 1000), page: page.slice(0, 200), nick: nick() || null, device: device(), platform: platform(), day: dayNumber() }) });
      return true;
    } catch (e) { return false; }
  }

  /* ---------- friends leagues ---------- */
  const code5 = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[rand(24)]).join("");
  async function joinLeague(code) {
    await api("league_members", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ code, device: device(), nick: nick() }) });
    if (!store.data.leagues.includes(code)) store.data.leagues.push(code);
    store.save();
  }
  async function renderLeagues() {
    app.innerHTML = "";
    app.append(h(`<h1 class="page-title">Friends leagues</h1>`));
    app.append(h(`<p class="note">Your own table with friends. Points come from everyone's daily puzzles; the table resets each week, and the season table runs all month.</p>`));
    if (!nick()) { app.append(nickForm(renderLeagues)); app.append(footer()); return; }
    const mine = h(`<div>${skeletonRows(3)}</div>`);
    app.append(mine);
    app.append(h(`<h3 class="section">Start a league</h3>`));
    const create = h(`<form class="joinform"><input type="text" maxlength="24" placeholder="League name" style="letter-spacing:0;text-transform:none;font-size:16px;font-stretch:100%;font-weight:600"><button class="btn primary" type="submit"><span>Create</span></button></form>`);
    create.onsubmit = async (e) => {
      e.preventDefault();
      const name = $("input", create).value.trim().slice(0, 24);
      if (!name) return toast("Give your league a name");
      if (!nickAllowed(name)) return toast("That league name isn't allowed. Please pick another.", "bad");
      try {
        let code = code5();
        for (let i = 0; i < 3; i++) {
          const r = await fetch(`${cfg.supabaseUrl}/rest/v1/leagues`, { method: "POST", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify({ code, name, owner: device() }) });
          if (r.ok) break;
          if (r.status !== 409) throw new Error(r.status);
          code = code5();
        }
        await joinLeague(code);
        award("league_founder");
        location.hash = `#/leagues/${code}`;
      } catch (e) { toast("Couldn't create the league. Check your connection.", "bad"); }
    };
    app.append(create);
    app.append(h(`<h3 class="section">Join with a code</h3>`));
    const join = h(`<form class="joinform"><input type="text" maxlength="5" placeholder="ABCDE" autocapitalize="characters"><button class="btn primary" type="submit"><span>Join</span></button></form>`);
    join.onsubmit = (e) => { e.preventDefault(); const v = $("input", join).value.trim().toUpperCase(); if (/^[A-Z]{5}$/.test(v)) location.hash = `#/leagues/${v}`; else toast("League codes are 5 letters"); };
    app.append(join);
    app.append(footer());
    try {
      const codes = store.data.leagues;
      const rows = codes.length ? await api(`leagues?code=in.(${codes.join(",")})&select=code,name`) : [];
      mine.innerHTML = rows.length ? "" : `<p class="note">You're not in a league yet. Start one and send the code to your friends.</p>`;
      if (rows.length) {
        mine.append(h(`<h3 class="section">Your leagues</h3>`));
        const nav = h(`<nav class="fixtures"></nav>`);
        rows.forEach((l) => nav.append(h(`<a class="fixture" href="#/leagues/${l.code}" style="--game:var(--green)"><span class="ico">${I.users}</span><span><h2>${esc(l.name)}</h2><p>Code ${esc(l.code)}</p></span><span class="res part">Open</span></a>`)));
        mine.append(nav);
      }
    } catch (e) { mine.innerHTML = ""; mine.append(offline("Check your connection and try again.")); }
  }
  async function renderLeague(code, tab = "week") {
    app.innerHTML = skeletonPage();
    let league, members;
    try {
      league = (await api(`leagues?code=eq.${code}&select=*`))[0];
      if (!league) { app.innerHTML = ""; app.append(h(`<div class="statblock"><h2>League ${esc(code)} not found</h2><p class="note">Check the code with your friend.</p></div>`)); return; }
      if (!nick()) { app.innerHTML = ""; app.append(nickForm(() => renderLeague(code, tab))); return; }
      if (!store.data.leagues.includes(code)) { await joinLeague(code); toast(`You joined ${league.name}`, "good"); }
      members = await api(`league_members?code=eq.${code}&select=device,nick`);
    } catch (e) { app.innerHTML = ""; app.append(offline("Check your connection and try again.")); return; }
    const day = dayNumber();
    const weekStart = (weekNumber() - 1) * 7 + 1;
    const now = new Date();
    const monthStart = dayNumber(new Date(now.getFullYear(), now.getMonth(), 1));
    const from = tab === "week" ? weekStart : tab === "today" ? day : Math.max(1, monthStart);
    app.innerHTML = "";
    app.append(h(`<header class="question" style="--game:var(--green)"><div class="kicker"><span>Friends league, code ${esc(code)}</span></div><h1>${esc(league.name)}</h1><p>${plural(members.length, "member")}. Share the code so friends can join.</p></header>`));
    const act = h(`<div class="actions" style="margin-top:0"></div>`);
    act.append(button("Invite friends", I.share, "primary", () => share(`Join my Football Legacy league "${league.name}". Code: ${code}\n${SITE_URL}#/leagues/${code}`)));
    app.append(act);
    const seg = h(`<div class="seg" style="margin-top:14px"><button data-t="today" class="${tab === "today" ? "on" : ""}">Today</button><button data-t="week" class="${tab === "week" ? "on" : ""}">This week</button><button data-t="month" class="${tab === "month" ? "on" : ""}">This month</button></div>`);
    seg.onclick = (e) => { const b = e.target.closest("button"); if (b) renderLeague(code, b.dataset.t); };
    app.append(seg);
    const list = h(`<ol class="table lboard">${Array.from({ length: 6 }, () => `<li class="skel-li"><div class="skel skel-row"></div></li>`).join("")}</ol>`);
    app.append(list);
    app.append(footer());
    try {
      const devs = members.map((m) => m.device);
      const rows = devs.length ? await api(`daily_board?select=device,total,games&device=in.(${devs.map(encodeURIComponent).join(",")})&day=gte.${from}&day=lte.${day}`) : [];
      const tot = new Map(members.map((m) => [m.device, { nick: m.nick, total: 0, games: 0 }]));
      for (const r of rows || []) { const a = tot.get(r.device); if (a) { a.total += r.total; a.games += r.games; } }
      const sorted = [...tot.entries()].sort((a, b) => b[1].total - a[1].total);
      list.innerHTML = "";
      let rank = 0, prev = null;
      sorted.forEach(([dev, a], i) => {
        if (a.total !== prev) { rank = i + 1; prev = a.total; }
        list.append(h(`<li class="${dev === device() ? "found" : ""} ${rank === 1 && a.total > 0 ? "top1" : ""}"><span class="pos">${rank}</span><span class="who"><span>${esc(a.nick)}</span><span class="muted small">${plural(a.games, "puzzle")}</span></span><span class="val">${a.total}</span></li>`));
      });
    } catch (e) { list.replaceWith(offline("Check your connection and try again.")); }
  }

  /* ---------- hall of fame: monthly champions ---------- */
  async function renderHall() {
    app.innerHTML = "";
    app.append(h(`<h1 class="page-title">Hall of fame</h1>`));
    app.append(h(`<p class="note">The player with the most points in each calendar month. The current month is still being played.</p>`));
    const list = h(`<ol class="hof">${Array.from({ length: 6 }, () => `<li class="skel-li"><div class="skel skel-row"></div></li>`).join("")}</ol>`);
    app.append(list);
    app.append(footer());
    try {
      const rows = await api(`daily_board?select=day,device,nick,total&order=day.asc&limit=20000`);
      const months = new Map();
      for (const r of rows || []) {
        const d = new Date(LAUNCH.getFullYear(), LAUNCH.getMonth(), LAUNCH.getDate() + r.day - 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (!months.has(key)) months.set(key, new Map());
        const m = months.get(key);
        const a = m.get(r.device) || { nick: r.nick, total: 0 };
        a.total += r.total; a.nick = r.nick;
        m.set(r.device, a);
      }
      const now = new Date();
      const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const keys = [...months.keys()].sort().reverse();
      list.innerHTML = keys.length ? "" : `<li><span></span><span class="muted">No champions yet. Play today's puzzles to start the race.</span><span></span></li>`;
      for (const k of keys) {
        const [dev, a] = [...months.get(k).entries()].sort((x, y) => y[1].total - x[1].total)[0];
        const label = new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
        const cur = k === curKey;
        if (!cur && dev === device()) award("monthly_champ");
        list.append(h(`<li class="${cur ? "current" : ""}"><span class="cup">${I.trophy}</span><span><b>${esc(a.nick)}</b><span>${esc(label)}${cur ? ", leading so far" : ", champion"}</span></span><span class="pts">${a.total}</span></li>`));
      }
    } catch (e) { list.replaceWith(offline("Check your connection and try again.")); }
  }

  function render(page, parts) {
    clearInterval(poll);
    if (!enabled) {
      app.innerHTML = "";
      app.append(h(`<div class="statblock"><h2>Online features are off</h2><p class="note">This copy of the game has no online database set up.</p></div>`));
      return;
    }
    if (page === "usage") renderUsage();
    else if (page === "leagues") { if (parts[1] && /^[A-Za-z]{5}$/.test(parts[1])) renderLeague(parts[1].toUpperCase()); else renderLeagues(); }
    else if (page === "halloffame") renderHall();
    else if (page === "leaderboard") renderBoard("today");
    else if (parts[1] && /^[A-Za-z]{4}$/.test(parts[1])) renderRoom(parts[1].toUpperCase());
    else renderLobby();
  }

  window.ONLINE = { enabled, submit, render, roomResult, flush, track, trackVisit, live, liveStrip, stopTimers, feedback };
  window.addEventListener("online", flush);
})();
