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
    const tabs = [["reports", "Reports"], ["feedback", "Feedback"], ["usage", "Usage"], ["leagues", "Leagues"], ["players", "Nicknames"], ["errors", "Errors"]];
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
              if (!confirm(`Delete "${l.name}" (${l.code}) and remove all ${n} members? This can't be undone.`)) return;
              await rpc("admin_delete_league", { p_code: l.code });
              leagues.splice(leagues.indexOf(l), 1); toast("League deleted", "good"); draw();
            } else {
              const box2 = $(".members", el);
              const mem = await ACCOUNT.api(`league_members?select=id,nick,created_at&code=eq.${encodeURIComponent(l.code)}&order=created_at.asc`);
              box2.innerHTML = mem.length ? "" : `<p class="note">No members.</p>`;
              for (const m of mem) {
                const row = h(`<div class="admin-row"><span>${esc(m.nick)}${nickAllowed(m.nick) ? "" : ' <span class="pill bad">bad name</span>'}</span><button class="btn quiet small"><span>Remove</span></button></div>`);
                $("button", row).onclick = async () => {
                  if (!confirm(`Remove ${m.nick} from ${l.name}?`)) return;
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
        if (!confirm("Delete this message?")) return;
        await ACCOUNT.api(`feedback?id=eq.${encodeURIComponent(r.id)}`, { method: "DELETE" });
        el.remove();
      };
      box.append(el);
    }
  },
  async players(box) {
    const banned = await ACCOUNT.api("banned?select=*&order=created_at.desc");
    const recent = await ACCOUNT.api(`scores?select=device,nick&day=gte.${dayNumber() - 6}&order=created_at.desc&limit=3000`);
    const byDev = new Map();
    for (const r of recent) if (!byDev.has(r.device)) byDev.set(r.device, r.nick);
    const bannedSet = new Set(banned.map((b) => b.device));
    box.innerHTML = "";
    const search = h(`<label class="field"><span>Find a nickname (players from the last 7 days)</span><input type="search" placeholder="Type part of a nickname"></label>`);
    const list = h(`<div></div>`);
    box.append(search, list);
    const draw = () => {
      const q = fold($("input", search).value);
      list.innerHTML = "";
      const rows = [...byDev.entries()].filter(([, n]) => !q || fold(n).includes(q)).slice(0, 60);
      for (const [dev, n] of rows) {
        const hidden = bannedSet.has(dev);
        const el = h(`<div class="admin-row"><span>${esc(n)}${hidden ? ' <span class="pill bad">hidden</span>' : ""}</span><button class="btn quiet small"><span>${hidden ? "Show again" : "Hide"}</span></button></div>`);
        $("button", el).onclick = async () => {
          if (hidden) { await ACCOUNT.api(`banned?device=eq.${encodeURIComponent(dev)}`, { method: "DELETE" }); bannedSet.delete(dev); }
          else {
            if (!confirm(`Hide "${n}" from all leaderboards and block new scores from this player?`)) return;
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
    clear.onclick = async () => { if (!confirm("Delete all error reports?")) return; await ACCOUNT.api("errors?id=gt.0", { method: "DELETE" }); ADMIN_TABS.errors(box); };
    if (groups.size) box.append(clear);
    for (const [msg, a] of [...groups.entries()].sort((x, y) => y[1].n - x[1].n)) {
      box.append(h(`<section class="statblock admin-item"><h2>${esc(msg)} <span class="pill">${a.n}x</span></h2>
        <p class="note">${esc([...a.pages].join(", "))}. ${esc([...a.versions].join(", "))}. Last ${when(a.last.created_at)}</p>
        ${a.last.stack ? `<pre class="admin-stack">${esc(a.last.stack)}</pre>` : ""}</section>`));
    }
  },
};
