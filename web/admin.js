/* Football Legacy admin (private): read feedback, see most-reported puzzles and errors, hide nicknames.
   Open #/admin and sign in with an email listed in the admins table. Access is enforced by the database. */
"use strict";

async function renderAdmin(tab = "reports") {
  app.innerHTML = "";
  app.append(h(`<h1 class="page-title">Admin</h1>`));
  if (!ACCOUNT.user()) {
    app.append(h(`<p class="note">Sign in with your admin email.</p>`));
    app.append(ACCOUNT.block());
    return;
  }
  let isAdmin = false;
  try { isAdmin = await ACCOUNT.api("rpc/is_admin", { method: "POST", body: "{}" }); } catch (e) { /* offline */ }
  if (!isAdmin) {
    app.append(h(`<div class="statblock"><h2>No access</h2><p class="note">${esc(ACCOUNT.user().email)} isn't an admin. Add it to the admins table in Supabase.</p></div>`));
    return;
  }
  const tabs = [["reports", "Reports"], ["feedback", "Feedback"], ["players", "Nicknames"], ["errors", "Errors"]];
  const seg = h(`<div class="seg">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>`);
  seg.onclick = (e) => { const b = e.target.closest("button"); if (b) renderAdmin(b.dataset.t); };
  app.append(seg);
  const box = h(`<div class="admin-box">${skeletonRows(5)}</div>`);
  app.append(box);
  try { await ADMIN_TABS[tab](box); }
  catch (e) { box.innerHTML = `<p class="note">Couldn't load this. Check the connection and that the admin SQL has been run.</p>`; }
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
        await ACCOUNT.api(`feedback?id=eq.${r.id}`, { method: "DELETE" });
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
