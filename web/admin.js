/* Football Legacy admin (private): read feedback, see most-reported puzzles and errors, hide nicknames.
   Open #/admin and sign in with an email listed in the admins table. Access is enforced by the database. */
"use strict";

async function renderAdmin(tab = "reports") {
  app.innerHTML = "";
  if (!ACCOUNT.user()) {
    // Neutral sign-in screen: nothing here says this is an admin page.
    app.append(h(`<h1 class="page-title">Sign in</h1>`));
    app.append(ACCOUNT.block());
    return;
  }
  app.innerHTML = skeletonPage();
  let st = null;
  try { st = await ACCOUNT.api("rpc/admin_status", { method: "POST", body: "{}" }); } catch (e) { st = null; }
  if (!location.hash.startsWith("#/admin")) return; // the player moved on while we checked
  if (!st || st.admin !== true) { location.replace("#/"); return; } // not an admin: behave like an unknown page
  app.innerHTML = "";
  if (st.ip_ok !== true) {
    // Only the admin email ever sees this: the network it's using isn't approved.
    const ips = [...new Set(st.ips || [])];
    const sql = ips[0] ? `insert into public.admin_ips (ip, note) values ('${ips[0]}', 'my network');` : "";
    const el = h(`<div><h1 class="page-title">Network not approved</h1><div class="statblock"><p class="note">Admin tools only open from approved IP addresses. This connection's address: <b>${esc(ips.join(", ") || "unknown")}</b>.</p>
      ${sql ? `<p class="note">If this is your network, approve it in the Supabase SQL Editor:</p><pre class="admin-stack" style="color:var(--text)">${esc(sql)}</pre>` : ""}
      <div class="actions left"><button class="btn quiet small"><span>Sign out</span></button></div></div></div>`);
    $("button", el).onclick = () => { ACCOUNT.signOut(); location.replace("#/"); };
    app.append(el);
    return;
  }
  const head = h(`<div class="admin-head"><h1 class="page-title">Admin</h1><button class="btn quiet small"><span>Sign out</span></button></div>`);
  $("button", head).onclick = () => { ACCOUNT.signOut(); location.replace("#/"); };
  app.append(head);
  const tabs = [["reports", "Reports"], ["feedback", "Feedback"], ["players", "Nicknames"], ["errors", "Errors"]];
  if (!tabs.some(([k]) => k === tab)) tab = "reports";
  const seg = h(`<div class="seg">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>`);
  seg.onclick = (e) => { const b = e.target.closest("button"); if (b) renderAdmin(b.dataset.t); };
  app.append(seg);
  const box = h(`<div class="admin-box">${skeletonRows(5)}</div>`);
  app.append(box);
  armAdminTimeout();
  try { await ADMIN_TABS[tab](box); }
  catch (e) { box.innerHTML = `<p class="note">Couldn't load this. Check your connection and try again.</p>`; }
}

/* Leave the admin screen after 15 minutes without activity, so an unattended phone doesn't stay open on it. */
function armAdminTimeout() {
  if (armAdminTimeout.on) return;
  armAdminTimeout.on = true;
  let last = Date.now();
  const touch = () => (last = Date.now());
  ["pointerdown", "keydown", "scroll"].forEach((ev) => addEventListener(ev, touch, { passive: true }));
  const t = setInterval(() => {
    if (!location.hash.startsWith("#/admin")) { clearInterval(t); armAdminTimeout.on = false; return; }
    if (Date.now() - last > 15 * 60 * 1000) { clearInterval(t); armAdminTimeout.on = false; app.innerHTML = ""; location.replace("#/"); }
  }, 30000);
}

const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const puzzleName = (page) => {
  const g = String(page || "").replace(/^#\/?/, "").split(/[/?]/)[0];
  return GAMES[g] ? GAMES[g].title : g || "Home";
};

const ADMIN_TABS = {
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
