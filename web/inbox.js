/* Football Legacy notifications: a private inbox per player (friends' challenges and answers).
   The website shows new ones when it opens; the Android app also checks in the background and
   shows phone notifications. Players with an account who don't use the app get an email too. */
"use strict";

const INBOX = (function () {
  const cfg = window.FB_CONFIG || {};
  let items = [];
  async function rpc(fn, args) {
    const auth = ACCOUNT.user() ? await ACCOUNT.token() : null;
    const r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: "POST", headers: { apikey: cfg.supabaseKey, "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify(args),
    });
    if (!r.ok) throw new Error(`${r.status}`);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  /** A secret inbox key for whoever is playing on this device (guest or account). */
  async function token() {
    if (!cfg.supabaseUrl) return null;
    const box = store.data.inbox;
    if (box && box.player === playerKey() && box.token) return box.token;
    const t = await rpc("inbox_register", { p_device: store.data.device });
    store.data.inbox = { token: t, player: playerKey() };
    store.save();
    if (window.ONLINE && window.ONLINE.syncRivals) window.ONLINE.syncRivals();
    return t;
  }
  async function check() {
    try {
      const t = await token();
      if (!t) return;
      items = (await rpc("inbox_fetch", { p_token: t, p_since: null, p_app: !!window.AndroidBridge })) || [];
      draw();
      if (items.length && !(location.hash === "" || location.hash === "#/")) toast(items.length === 1 ? items[0].title : `${items.length} new notifications`, "good", 3500);
    } catch (e) { /* offline or not set up yet: try next time */ }
  }
  async function read(ids) {
    items = items.filter((x) => !ids.includes(x.id));
    draw();
    try { await rpc("inbox_read", { p_token: store.data.inbox.token, p_ids: ids }); } catch (e) { /* next time */ }
  }
  /** Shows unread notifications at the top of the home page. */
  function draw() {
    const old = $("#inbox");
    if (old) old.remove();
    if (!items.length || !(location.hash === "" || location.hash === "#/")) return;
    const box = h(`<section id="inbox" class="inbox" aria-label="Notifications"></section>`);
    for (const n of items.slice(-5).reverse()) {
      const el = h(`<div class="inbox-item"><a href="${esc(n.link || "#/")}"><b>${esc(n.title)}</b><span>${esc(n.body)}</span></a><button class="close" aria-label="Dismiss">${I.close}</button></div>`);
      $("a", el).onclick = () => read([n.id]);
      $("button", el).onclick = () => read([n.id]);
      box.append(el);
    }
    if (items.length > 1) {
      const all = h(`<button class="linkbtn inbox-clear">Clear all</button>`);
      all.onclick = () => read(items.map((x) => x.id));
      box.append(all);
    }
    const anchor = $(".matchday", app);
    if (anchor) anchor.after(box); else app.prepend(box);
  }
  return { check, draw, token };
})();
