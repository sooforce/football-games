/* Football Legacy admin tools. This file is only downloaded after the database has confirmed
   the signed-in email is the admin and the network is approved (see openAdmin in account.js).
   Every action is also checked by the database, so this code grants nothing by itself. */
"use strict";

window.ADMIN = {
  render(tab = "reports") {
    app.innerHTML = "";
    const head = h(`<div class="admin-head"><h1 class="page-title">Admin</h1><button class="btn quiet small"><span>Sign out</span></button></div>`);
    $("button", head).onclick = () => { ACCOUNT.signOut(); location.replace("#/"); };
    app.append(head);
    const tabs = [["reports", "Reports"], ["puzzles", "Puzzles"], ["feedback", "Feedback"], ["usage", "Usage"], ["suspicious", "Suspicious"], ["leagues", "Leagues"], ["players", "Nicknames"], ["errors", "Errors"]];
    if (!tabs.some(([k]) => k === tab)) tab = "reports";
    const seg = h(`<div class="seg admin-tabs" role="tablist">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>`);
    seg.onclick = (e) => { const b = e.target.closest("button"); if (b) history.replaceState(null, "", `#/admin/${b.dataset.t}`), ADMIN.render(b.dataset.t); };
    app.append(seg);
    const box = h(`<div class="admin-box">${skeletonRows(5)}</div>`);
    app.append(box);
    armAdminTimeout();
    ADMIN_TABS[tab](box).catch(() => { box.innerHTML = `<p class="note">Couldn't load this. Check your connection and try again.</p>`; });
  },
};

/* The admin session ends after 5 minutes without activity: the player is signed out on this device
   and on the server, and has to sign in with a new email code to come back. */
function armAdminTimeout() {
  if (armAdminTimeout.on) return;
  armAdminTimeout.on = true;
  let stamped = 0;
  const touch = () => { if (Date.now() - stamped > 5000) { stamped = Date.now(); markAdminActive(); } };
  const events = ["pointerdown", "keydown", "scroll", "touchstart"];
  const stop = () => { clearInterval(t); document.removeEventListener("visibilitychange", check); events.forEach((ev) => removeEventListener(ev, touch)); armAdminTimeout.on = false; };
  const check = () => {
    if (!location.hash.startsWith("#/admin")) return stop();
    let last = 0;
    try { last = Number(localStorage.getItem(ADMIN_ACTIVE_KEY)) || 0; } catch (e) { /* ignore */ }
    if (Date.now() - last > ADMIN_IDLE_MS) {
      stop();
      app.innerHTML = "";
      ACCOUNT.signOut();
      location.replace("#/");
      setTimeout(() => toast("Signed out after 5 minutes without activity", "", 3500), 300);
    }
  };
  events.forEach((ev) => addEventListener(ev, touch, { passive: true }));
  document.addEventListener("visibilitychange", check); // phones pause timers while locked; check on return
  const t = setInterval(check, 10000);
}

const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const puzzleName = (page) => {
  const g = String(page || "").replace(/^#\/?/, "").split(/[/?]/)[0];
  return GAMES[g] ? GAMES[g].title : g || "Home";
};

const ADMIN_TABS = {
  async usage(body) {
    body.innerHTML = `<p class="note">Anonymous counts from the website and the Android app. A player is one device. Only admins can see this.</p>${skeletonRows(4)}`;
    const intro = body.firstElementChild;
    const today = dayNumber();
    {
      const [daily, games] = await Promise.all([
        ACCOUNT.api(`usage_daily?select=*&day=gte.${today - 29}&order=day.asc`),
        ACCOUNT.api(`usage_games?select=*&day=gte.${today - 6}`),
      ]);
      body.innerHTML = "";
      body.append(intro);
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
    }
  },
  async leagues(box) {
    const leagues = await ACCOUNT.api("leagues?select=code,name,created_at,league_members(count)&order=created_at.desc&limit=500");
    box.innerHTML = "";
    const search = h(`<label class="field"><span>Find a league by name or code</span><input type="search" placeholder="Type part of a name"></label>`);
    const list = h(`<div></div>`);
    box.append(search, list);
    const rpc = (fn, args) => ACCOUNT.api(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
    const draw = () => {
      const q = fold($("input", search).value);
      list.innerHTML = "";
      const rows = leagues.filter((l) => !q || fold(l.name).includes(q) || fold(l.code).includes(q))
        .sort((a, b) => nickAllowed(a.name) - nickAllowed(b.name)).slice(0, 80);
      if (!rows.length) list.innerHTML = `<p class="note">No leagues match.</p>`;
      for (const l of rows) {
        const n = (l.league_members && l.league_members[0] && l.league_members[0].count) || 0;
        const bad = !nickAllowed(l.name);
        const el = h(`<section class="statblock admin-item ${bad ? "flagged" : ""}"><h2>${esc(l.name)} <span class="pill">${esc(l.code)}</span> <span class="pill">${plural(n, "member")}</span>${bad ? ' <span class="pill bad">bad name</span>' : ""}</h2>
          <div class="actions left"><button class="btn quiet small" data-a="members"><span>Members</span></button><button class="btn quiet small" data-a="rename"><span>Rename</span></button><button class="btn quiet small" data-a="delete"><span>Delete league</span></button></div><div class="members"></div></section>`);
        el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
          try {
            if (b.dataset.a === "rename") {
              const name = (prompt("New league name (up to 24 characters):", l.name) || "").trim().slice(0, 24);
              if (!name || name === l.name) return;
              if (!nickAllowed(name)) return toast("That name isn't allowed", "bad");
              await rpc("admin_rename_league", { p_code: l.code, p_name: name });
              l.name = name; toast("League renamed", "good"); draw();
            } else if (b.dataset.a === "delete") {
              if (!(await ask(`Delete "${l.name}" (${l.code}) and remove all ${n} members? This can't be undone.`, "Delete"))) return;
              await rpc("admin_delete_league", { p_code: l.code });
              leagues.splice(leagues.indexOf(l), 1); toast("League deleted", "good"); draw();
            } else {
              const box2 = $(".members", el);
              const mem = await ACCOUNT.api(`league_members?select=id,nick,created_at&code=eq.${encodeURIComponent(l.code)}&order=created_at.asc`);
              box2.innerHTML = mem.length ? "" : `<p class="note">No members.</p>`;
              for (const m of mem) {
                const row = h(`<div class="admin-row"><span>${esc(m.nick)}${nickAllowed(m.nick) ? "" : ' <span class="pill bad">bad name</span>'}</span><button class="btn quiet small"><span>Remove</span></button></div>`);
                $("button", row).onclick = async () => {
                  if (!(await ask(`Remove ${m.nick} from ${l.name}?`, "Remove"))) return;
                  try { await rpc("admin_remove_member", { p_id: m.id }); row.remove(); toast("Member removed", "good"); }
                  catch (e) { toast("Couldn't remove them. Try again.", "bad"); }
                };
                box2.append(row);
              }
            }
          } catch (e) { toast("That didn't work. Check your connection and try again.", "bad"); }
        }));
        list.append(el);
      }
    };
    $("input", search).oninput = draw;
    draw();
  },
  async reports(box) {
    const rows = await ACCOUNT.api("feedback?select=id,created_at,message,page,day,nick&order=created_at.desc&limit=1000");
    const groups = new Map();
    for (const r of rows) {
      const g = String(r.page || "").replace(/^#\/?/, "").split(/[/?]/)[0];
      if (!GAMES[g]) continue;
      const k = `${g}:${r.page && r.page.includes("practice") ? "practice" : r.day}`;
      const a = groups.get(k) || { game: g, day: r.day, practice: k.endsWith("practice"), items: [] };
      a.items.push(r);
      groups.set(k, a);
    }
    const list = [...groups.values()].sort((a, b) => b.items.length - a.items.length);
    box.innerHTML = list.length ? "" : `<p class="note">No puzzle reports yet.</p>`;
    for (const g of list) {
      const flag = g.items.length >= 2;
      box.append(h(`<section class="statblock admin-item ${flag ? "flagged" : ""}"><h2>${esc(GAMES[g.game].title)} ${g.practice ? "(practice)" : `matchday ${g.day}`}
        <span class="pill ${flag ? "bad" : ""}">${plural(g.items.length, "report")}${flag ? ", needs checking" : ""}</span></h2>
        ${g.items.map((r) => `<p class="admin-msg">${esc(r.message)}<small>${esc(r.nick || "Anonymous")}, ${when(r.created_at)}</small></p>`).join("")}</section>`));
    }
  },
  async feedback(box) {
    const rows = await ACCOUNT.api("feedback?select=*&order=created_at.desc&limit=200");
    box.innerHTML = rows.length ? "" : `<p class="note">No messages yet.</p>`;
    for (const r of rows) {
      const el = h(`<section class="statblock admin-item"><p class="admin-msg">${esc(r.message)}<small>${esc(r.nick || "Anonymous")}, ${esc(puzzleName(r.page))}${r.day ? `, matchday ${r.day}` : ""}, ${esc(r.platform || "")}, ${when(r.created_at)}</small></p>
        <button class="btn quiet small"><span>Delete</span></button></section>`);
      $("button", el).onclick = async () => {
        if (!(await ask("Delete this message?", "Delete"))) return;
        await ACCOUNT.api(`feedback?id=eq.${encodeURIComponent(r.id)}`, { method: "DELETE" });
        el.remove();
      };
      box.append(el);
    }
  },
  async players(box) {
    const banned = await ACCOUNT.api("banned?select=*&order=created_at.desc");
    const recent = await ACCOUNT.api(`scores?select=device,nick,created_at&day=gte.${dayNumber() - 6}&order=created_at.desc&limit=5000`);
    const byDev = new Map();
    for (const r of recent) if (!byDev.has(r.device)) byDev.set(r.device, r.nick);
    const isAccount = (d) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(d);
    const bannedSet = new Set(banned.map((b) => b.device));
    box.innerHTML = "";
    // Same nickname on several player codes (devices played before signing in): offer to merge them.
    const groups = new Map();
    for (const [dev, n] of byDev) { const k = fold(n); (groups.get(k) || groups.set(k, []).get(k)).push(dev); }
    const dupes = [...groups.values()].filter((g) => g.length > 1 && !/^guest/i.test(byDev.get(g[0])));
    if (dupes.length) {
      const sec = h(`<section class="statblock"><h2>Same nickname, several rows</h2><p class="note">These players show up more than once on leaderboards, usually from playing on a device before signing in. Merging keeps the best score for each puzzle and moves everything onto the account that owns the nickname (or the newest row if nobody owns it). It also merges two accounts using the same nickname.</p></section>`);
      for (const g of dupes) {
        const target = g.find(isAccount) || g[0];
        const row = h(`<div class="admin-row"><span>${esc(byDev.get(target))} <span class="pill">${g.length} rows</span>${g.some(isAccount) ? ' <span class="pill">has account</span>' : ""}</span><button class="btn quiet small"><span>Merge into one</span></button></div>`);
        $("button", row).onclick = async () => {
          if (!(await ask(`Merge ${g.length} rows of "${byDev.get(target)}" into one? This can't be undone.`, "Merge"))) return;
          try {
            // The database merges every row with this nickname into the account that owns it.
            const n = (await ACCOUNT.api("rpc/admin_merge_nick", { method: "POST", body: JSON.stringify({ p_nick: byDev.get(target) }) })) || 0;
            toast(`Merged (${plural(n, "score")} moved)`, "good");
            ADMIN_TABS.players(box);
          } catch (e) { toast("Couldn't merge. Has the latest SQL been run?", "bad"); }
        };
        sec.append(row);
      }
      box.append(sec);
    }
    const search = h(`<label class="field"><span>Find a nickname (players from the last 7 days)</span><input type="search" placeholder="Type part of a nickname"></label>`);
    const list = h(`<div></div>`);
    box.append(search, list);
    const draw = () => {
      const q = fold($("input", search).value);
      list.innerHTML = "";
      const rows = [...byDev.entries()].filter(([, n]) => !q || fold(n).includes(q)).slice(0, 60);
      for (const [dev, n] of rows) {
        const hidden = bannedSet.has(dev);
        const el = h(`<div class="admin-row"><span>${esc(n)}${isAccount(dev) ? ' <span class="pill">account</span>' : ""}${hidden ? ' <span class="pill bad">hidden</span>' : ""}</span><button class="btn quiet small"><span>${hidden ? "Show again" : "Hide"}</span></button></div>`);
        $("button", el).onclick = async () => {
          if (hidden) { await ACCOUNT.api(`banned?device=eq.${encodeURIComponent(dev)}`, { method: "DELETE" }); bannedSet.delete(dev); }
          else {
            if (!(await ask(`Hide "${n}" from all leaderboards and block new scores from this player?`, "Hide"))) return;
            await ACCOUNT.api("banned", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ device: dev, nick: n }) });
            bannedSet.add(dev);
          }
          draw();
        };
        list.append(el);
      }
      if (!rows.length) list.innerHTML = `<p class="note">No players match.</p>`;
    };
    $("input", search).oninput = draw;
    draw();
    if (banned.length) box.append(h(`<p class="note">${plural(banned.length, "nickname")} hidden in total.</p>`));
  },

  async errors(box) {
    const rows = await ACCOUNT.api("errors?select=*&order=created_at.desc&limit=500");
    const groups = new Map();
    for (const r of rows) {
      const a = groups.get(r.message) || { n: 0, last: r, pages: new Set(), versions: new Set() };
      a.n++; a.pages.add(puzzleName(r.page)); a.versions.add(`${r.platform || "?"} ${r.version || ""}`.trim());
      groups.set(r.message, a);
    }
    box.innerHTML = groups.size ? "" : `<p class="note">No errors reported. Nice.</p>`;
    const clear = h(`<button class="btn quiet small"><span>Clear all errors</span></button>`);
    clear.onclick = async () => { if (!(await ask("Delete all error reports?", "Delete all"))) return; await ACCOUNT.api("errors?id=gt.0", { method: "DELETE" }); ADMIN_TABS.errors(box); };
    if (groups.size) box.append(clear);
    for (const [msg, a] of [...groups.entries()].sort((x, y) => y[1].n - x[1].n)) {
      box.append(h(`<section class="statblock admin-item"><h2>${esc(msg)} <span class="pill">${a.n}x</span></h2>
        <p class="note">${esc([...a.pages].join(", "))}. ${esc([...a.versions].join(", "))}. Last ${when(a.last.created_at)}</p>
        ${a.last.stack ? `<pre class="admin-stack">${esc(a.last.stack)}</pre>` : ""}</section>`));
    }
  },
};

/* ---------- puzzle editor ---------- */
const EDIT_GAMES = ["top10", "legends", "lineup", "missing", "grid", "hotcold", "whoami", "career", "transfer", "kits", "timeline"];
const SEEDED = ["kits", "timeline"];
function describePuzzle(game, ref) {
  if (game === "top10" || game === "legends") { const L = (game === "top10" ? S.top10 : S.legends).lists[ref]; return L ? `${L.title} (${L.sub})` : "?"; }
  if (game === "lineup" || game === "missing") { const L = S.lineups.lineups[ref]; return L ? `${L.team}, ${L.comp} against ${L.opponent}, ${L.date}` : "?"; }
  if (game === "grid") { const G = S.grids.grids[ref]; return G ? `${G.r.map(critLabel).join(", ")} against ${G.c.map(critLabel).join(", ")}` : "?"; }
  if (SEEDED.includes(game)) return `Puzzle generated for that matchday (number ${ref})`;
  const p = S.byId.get(ref); return p ? `Mystery player: ${p.n}` : `Player ${ref}`;
}
ADMIN_TABS.puzzles = async function (box) {
  const ov = await ACCOUNT.api("puzzle_overrides?select=*&order=updated_at.desc");
  const today = dayNumber();
  box.innerHTML = "";
  const form = h(`<section class="statblock"><h2>Find a puzzle</h2><div class="admin-pick">
    <label class="field"><span>Game</span><select>${EDIT_GAMES.map((g) => `<option value="${g}">${esc(GAMES[g].title)}</option>`).join("")}</select></label>
    <label class="field"><span>Matchday (today is ${today})</span><input type="number" min="1" value="${today}"></label></div>
    <p class="note">Hiding takes effect from tomorrow, so nobody's game changes mid-day. Fixes apply as soon as players reopen the game.</p></section>`);
  const out = h(`<div></div>`);
  box.append(form, out);
  const sel = $("select", form), dayIn = $("input", form);
  const save = async (row) => {
    await ACCOUNT.api("puzzle_overrides?on_conflict=game,ref", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) });
    toast("Saved", "good");
  };
  const show = () => {
    const game = sel.value, day = Math.max(1, +dayIn.value || today);
    withExtra(() => {
      const ref = dailyRef(game, day);
      const key = SEEDED.includes(game) ? String(day) : String(ref);
      const cur = (S.ov[game] || {})[key] || {};
      const hidden = cur.hidden_from != null;
      out.innerHTML = "";
      const el = h(`<section class="statblock admin-item ${hidden ? "flagged" : ""}"><h2>${esc(GAMES[game].title)}, matchday ${day} ${hidden ? '<span class="pill bad">hidden</span>' : ""}</h2>
        <p class="admin-msg">${esc(describePuzzle(game, ref))}</p><div class="actions left"><button class="btn quiet small" data-a="hide"><span>${hidden ? "Show again" : "Hide from tomorrow"}</span></button></div><div class="edit"></div></section>`);
      $("[data-a=hide]", el).onclick = async () => {
        if (!hidden && !(await ask("Hide this puzzle from tomorrow? Players will get the next one instead.", "Hide"))) return;
        try {
          await save({ game, ref: key, hidden_from: hidden ? null : SEEDED.includes(game) ? Math.max(day, today + 1) : today + 1, patch: cur.patch || null });
          await loadOverrides();
          show();
        } catch (e) { toast("Couldn't save. Check your connection.", "bad"); }
      };
      const edit = $(".edit", el);
      if (game === "top10" || game === "legends") {
        const L = (game === "top10" ? S.top10 : S.legends).lists[ref];
        const rows = L.answers.map((a) => ({ ...a }));
        edit.innerHTML = `<h3 class="section">Fix the answers</h3><p class="note">Change a number, or type a player's name to swap who is in that place.</p>`;
        const list = h(`<div></div>`);
        rows.forEach((a, i) => {
          const p = S.byId.get(a.id);
          const r = h(`<div class="admin-row ans"><b>${a.rank}</b><input class="who" type="text" value="${esc(p ? p.n : a.id)}" aria-label="Player"><input class="val" type="number" value="${esc(a.value ?? "")}" aria-label="Value"></div>`);
          $(".val", r).oninput = (e) => { rows[i].value = e.target.value === "" ? null : +e.target.value; };
          $(".who", r).onchange = (e) => {
            const q = fold(e.target.value);
            const hit = S.players.find((x) => x.key === q) || S.players.find((x) => x.key.includes(q));
            if (!hit) { toast("No player found with that name", "bad"); e.target.value = p ? p.n : ""; return; }
            rows[i].id = hit.id; e.target.value = hit.n;
          };
          list.append(r);
        });
        edit.append(list);
        const b = h(`<button class="btn primary small"><span>Save answers</span></button>`);
        b.onclick = async () => { try { await save({ game, ref: key, hidden_from: cur.hidden_from ?? null, patch: { answers: rows } }); await loadOverrides(); show(); } catch (e) { toast("Couldn't save.", "bad"); } };
        edit.append(b);
      } else if (game === "lineup" || game === "missing") {
        const LU = S.lineups.lineups[ref];
        const fix = {};
        edit.innerHTML = `<h3 class="section">Fix names and numbers</h3><p class="note">Fixes the same line-up in Line-Up and Who's Missing.</p>`;
        LU.xi.forEach((q, i) => {
          const r = h(`<div class="admin-row ans"><b>${esc(POS_SHORT[q.pos] || "")}</b><input class="who" type="text" value="${esc(q.name)}" aria-label="Name"><input class="val" type="number" value="${esc(q.num ?? "")}" aria-label="Shirt number"></div>`);
          $(".who", r).oninput = (e) => { (fix[i] = fix[i] || {}).name = e.target.value.trim(); fix[i].full = e.target.value.trim(); };
          $(".val", r).oninput = (e) => { (fix[i] = fix[i] || {}).num = e.target.value === "" ? null : +e.target.value; };
          edit.append(r);
        });
        const b = h(`<button class="btn primary small"><span>Save line-up</span></button>`);
        b.onclick = async () => {
          try {
            const merged = { ...(((S.ov.lineup || {})[String(ref)] || {}).patch || {}).xi, ...fix };
            await save({ game: "lineup", ref: String(ref), hidden_from: ((S.ov.lineup || {})[String(ref)] || {}).hidden_from ?? null, patch: { xi: merged } });
            await loadOverrides(); show();
          } catch (e) { toast("Couldn't save.", "bad"); }
        };
        edit.append(b);
      }
      out.append(el);
    });
  };
  sel.onchange = show; dayIn.onchange = show;
  show();
  if (ov.length) {
    box.append(h(`<h3 class="section">All fixes and hidden puzzles</h3>`));
    for (const r of ov) box.append(h(`<div class="admin-row"><span>${esc((GAMES[r.game] || {}).title || r.game)}: ${esc(r.hidden_from != null ? `hidden from matchday ${r.hidden_from}` : "answers fixed")}<small class="muted"> (${esc(r.ref)})</small></span></div>`));
  }
};

/* ---------- suspicious scores ---------- */
const FAST_SECONDS = { top10: 40, legends: 40, grid: 45, lineup: 60, missing: 8, timeline: 15, hotcold: 15, whoami: 8, career: 8, transfer: 8, kits: 30 };
ADMIN_TABS.suspicious = async function (box) {
  const from = dayNumber() - 6;
  const [scores, starts] = await Promise.all([
    ACCOUNT.api(`scores?select=device,nick,game,day,pts,created_at&day=gte.${from}&game=not.in.(higherlower,speed,weekly)&limit=20000`),
    ACCOUNT.api(`events?select=device,game,day,created_at&kind=eq.start&day=gte.${from}&limit=50000`),
  ]);
  const banned = new Set((await ACCOUNT.api("banned?select=device")).map((b) => b.device));
  const startMap = new Map();
  for (const e of starts) { const k = `${e.device}|${e.game}|${e.day}`; (startMap.get(k) || startMap.set(k, []).get(k)).push(Date.parse(e.created_at)); }
  const per = new Map();
  for (const s of scores) {
    const a = per.get(s.device) || { nick: s.nick, days: new Map(), fast: [], perfect: 0 };
    a.nick = s.nick;
    const d = a.days.get(s.day) || [];
    d.push(s.pts); a.days.set(s.day, d);
    if (s.pts === 100) a.perfect++;
    const st = (startMap.get(`${s.device}|${s.game}|${s.day}`) || []).filter((t) => t <= Date.parse(s.created_at));
    if (st.length && s.pts >= 90) {
      const secs = (Date.parse(s.created_at) - Math.max(...st)) / 1000;
      if (secs < (FAST_SECONDS[s.game] || 10)) a.fast.push(`${GAMES[s.game] ? GAMES[s.game].title : s.game} ${s.pts} in ${Math.round(secs)}s`);
    }
    per.set(s.device, a);
  }
  const flagged = [...per.entries()].map(([dev, a]) => {
    const perfectDays = [...a.days.values()].filter((xs) => xs.length >= 4 && xs.reduce((x, y) => x + y, 0) / xs.length >= 95).length;
    const why = [];
    if (perfectDays >= 4) why.push(`near-perfect on ${perfectDays} of the last 7 days`);
    if (a.fast.length >= 2) why.push(`very fast: ${a.fast.slice(0, 3).join(", ")}`);
    return { dev, nick: a.nick, why, score: perfectDays + a.fast.length };
  }).filter((x) => x.why.length).sort((a, b) => b.score - a.score);
  box.innerHTML = `<p class="note">Players from the last 7 days with near-perfect scores almost every day, or top scores sent within seconds of opening a game. Being listed isn't proof: some people are just very good.</p>`;
  if (!flagged.length) box.append(h(`<p class="note"><b>Nothing suspicious right now.</b></p>`));
  for (const f of flagged) {
    const isHidden = banned.has(f.dev);
    const el = h(`<section class="statblock admin-item"><h2>${esc(f.nick)} ${isHidden ? '<span class="pill bad">hidden</span>' : ""}</h2><p class="note">${esc(f.why.join("; "))}.</p>
      <div class="actions left"><button class="btn quiet small"><span>${isHidden ? "Show again" : "Hide from leaderboards"}</span></button></div></section>`);
    $("button", el).onclick = async () => {
      try {
        if (isHidden) await ACCOUNT.api(`banned?device=eq.${encodeURIComponent(f.dev)}`, { method: "DELETE" });
        else await ACCOUNT.api("banned", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ device: f.dev, nick: f.nick }) });
        ADMIN_TABS.suspicious(box);
      } catch (e) { toast("That didn't work. Try again.", "bad"); }
    };
    box.append(el);
  }
};
