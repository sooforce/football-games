/* Football Legacy accounts: optional email sign-in with a one-time code (no password),
   progress sync across devices, nickname filter, error reporting. Uses Supabase Auth + REST. */
"use strict";

/* ---------- nickname filter (the database runs the same check) ---------- */
const BLOCKED_NICK = /(fuck|shit|cunt|bitch|nigg|fag|whore|slut|rape|nazi|hitler|pussy|wank|twat|retard|porn|asshole|bastard|kys|malaka|poust)/;
function nickAllowed(n) {
  const s = fold(n).replace(/[013457@$]/g, (c) => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" }[c])).replace(/[^a-z]/g, "");
  return !BLOCKED_NICK.test(s);
}
/** Cleans a typed nickname. Returns "" (and explains) when it isn't allowed. */
function cleanNick(v) {
  v = String(v || "").trim().replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16);
  if (v && !nickAllowed(v)) { toast("That nickname isn't allowed. Please pick another.", "bad", 2600); return ""; }
  return v;
}

const ADMIN_ACTIVE_KEY = "football-legacy:admin-active";
const ADMIN_IDLE_MS = 5 * 60 * 1000;
function markAdminActive() { try { localStorage.setItem(ADMIN_ACTIVE_KEY, String(Date.now())); } catch (e) { /* ignore */ } }

const ACCOUNT = (function () {
  const cfg = window.FB_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const KEY = "football-legacy:auth";
  let session = null;
  try { session = JSON.parse(localStorage.getItem(KEY)); } catch (e) { session = null; }
  const saveSession = (s) => { session = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };

  async function auth(path, body) {
    const r = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, {
      method: "POST", headers: { apikey: cfg.supabaseKey, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const t = await r.text();
    const j = t ? JSON.parse(t) : {};
    if (!r.ok) { const err = new Error(j.msg || j.error_description || j.message || `Error ${r.status}`); err.status = r.status; throw err; }
    return j;
  }
  function keep(j) {
    saveSession({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, id: j.user && j.user.id, email: j.user && j.user.email });
  }
  async function token() {
    if (!session) return null;
    if (Date.now() < session.exp - 60000) return session.access;
    try { keep(await auth("token?grant_type=refresh_token", { refresh_token: session.refresh })); return session.access; }
    catch (e) { if (e.status === 400 || e.status === 401) saveSession(null); return null; }
  }
  /** REST call as the signed-in player. */
  async function api(path, opts = {}) {
    const t = await token();
    if (!t) throw new Error("signed-out");
    const r = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
      ...opts, headers: { apikey: cfg.supabaseKey, Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(opts.headers || {}) },
    });
    if (!r.ok) throw new Error(`${r.status}`);
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  }

  const sendCode = (email) => {
    try { localStorage.setItem("football-legacy:return", location.hash || "#/profile"); } catch (e) { /* ignore */ }
    const back = location.protocol === "https:" ? `?redirect_to=${encodeURIComponent(location.origin + location.pathname)}` : "";
    return auth(`otp${back}`, { email, create_user: true });
  };
  async function verify(email, code) {
    let j;
    try { j = await auth("verify", { type: "email", email, token: code }); }
    catch (e) { j = await auth("verify", { type: "signup", email, token: code }); }
    keep(j);
    await pull(true);
  }

  /* ---------- progress sync ---------- */
  const LOCAL_ONLY = ["remind", "remindAt", "lastVersion"];
  function syncable() {
    const d = {};
    for (const [k, v] of Object.entries(store.data)) if (!LOCAL_ONLY.includes(k)) d[k] = v;
    return d;
  }
  const weight = (s) => (s && s.done ? 1e6 : 0) + JSON.stringify(s || "").length;
  function merge(local, remote) {
    const out = { ...remote, ...local };
    out.daily = { ...(remote.daily || {}) };
    for (const [k, v] of Object.entries(local.daily || {})) if (weight(v) >= weight(out.daily[k])) out.daily[k] = v;
    out.stats = { ...(remote.stats || {}) };
    for (const [g, v] of Object.entries(local.stats || {})) {
      const r = out.stats[g];
      out.stats[g] = !r || v.played > r.played || (v.played === r.played && (v.last || 0) >= (r.last || 0)) ? v : r;
    }
    out.badges = { ...(remote.badges || {}) };
    for (const [b, d] of Object.entries(local.badges || {})) out.badges[b] = out.badges[b] ? Math.min(out.badges[b], d) : d;
    out.best = { ...(remote.best || {}) };
    for (const [k, v] of Object.entries(local.best || {})) out.best[k] = Math.max(v || 0, out.best[k] || 0);
    out.seen = { ...(remote.seen || {}), ...(local.seen || {}) };
    out.leagues = [...new Set([...(remote.leagues || []), ...(local.leagues || [])])];
    out.coins = Math.max(local.coins || 0, remote.coins || 0);
    out.nick = local.nick || remote.nick;
    // One leaderboard identity for every device you sign in on.
    out.device = remote.device || local.device;
    return out;
  }
  let pushTimer = null, pulling = false;
  function schedulePush() {
    if (!session || pulling) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 2500);
  }
  async function push() {
    if (!session) return false;
    try {
      await api("progress?on_conflict=user_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ user_id: session.id, data: syncable(), updated_at: new Date().toISOString() }) });
      session.synced = Date.now();
      saveSession(session);
      return true;
    } catch (e) { return false; }
  }
  async function pull(fromSignIn) {
    if (!session) return false;
    pulling = true;
    try {
      const rows = await api("progress?select=data");
      if (rows && rows[0] && rows[0].data) {
        const keepLocal = {};
        for (const k of LOCAL_ONLY) keepLocal[k] = store.data[k];
        store.data = { ...merge(store.data, rows[0].data), ...keepLocal };
        store.save();
        store.load();
        updateCoins();
      }
      pulling = false;
      await push();
      if (fromSignIn) route();
      return true;
    } catch (e) { pulling = false; return false; }
  }
  function signOut() {
    clearTimeout(pushTimer);
    // End the session on the server too, so its refresh token can't be reused.
    if (session && session.access) fetch(`${cfg.supabaseUrl}/auth/v1/logout`, { method: "POST", headers: { apikey: cfg.supabaseKey, Authorization: `Bearer ${session.access}` } }).catch(() => {});
    saveSession(null);
    try { localStorage.removeItem(ADMIN_ACTIVE_KEY); } catch (e) { /* ignore */ }
  }
  async function deleteAccount() {
    await api("rpc/delete_my_account", { method: "POST", body: "{}" });
    signOut();
  }

  /* ---------- profile block ---------- */
  function block() {
    const el = h(`<section class="statblock account"></section>`);
    const draw = (step, email) => {
      if (session) {
        const when = session.synced ? new Date(session.synced).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "not yet";
        el.innerHTML = `<h2>Your account</h2><p class="note">Signed in as <b>${esc(session.email || "")}</b>. Your progress, coins, streaks and badges sync to every device you sign in on. Last synced: ${when}.</p>
          <div class="actions left"><button class="btn" data-a="sync"><span>Sync now</span></button><button class="btn quiet" data-a="out"><span>Sign out</span></button><button class="btn quiet danger" data-a="del"><span>Delete my account</span></button></div>`;
      } else if (step === "code") {
        el.innerHTML = `<h2>Enter your code</h2><p class="note">We sent a sign-in code to <b>${esc(email)}</b>. It can take a minute to arrive; check spam too.</p>
          <form class="authform"><label class="field"><span>Code from the email</span><input inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456"></label>
          <button class="btn primary" type="submit"><span>Sign in</span></button></form><button class="linkbtn" data-a="back">Use a different email</button>`;
      } else {
        el.innerHTML = `<h2>Keep your progress safe</h2><p class="note">Sign in with your email to keep your streaks, coins and badges if you change phone, and to play on the app and the website with the same progress. No password: we email you a code. Optional.</p>
          <form class="authform"><label class="field"><span>Email</span><input type="email" autocomplete="email" required placeholder="you@example.com"></label>
          <button class="btn primary" type="submit"><span>Email me a code</span></button></form>`;
      }
      const form = $("form", el);
      if (form) form.onsubmit = async (e) => {
        e.preventDefault();
        const input = $("input", form), btn = $("button", form);
        btn.disabled = true;
        try {
          if (step === "code") { await verify(email, input.value.trim()); toast("Signed in. Your progress is synced.", "good"); }
          else { const em = input.value.trim().toLowerCase(); await sendCode(em); draw("code", em); }
        } catch (err) {
          btn.disabled = false;
          const m = String(err.message || "");
          toast(/email rate limit/i.test(m) ? "Too many sign-in emails were sent in the last hour. Please try again later." :
            /rate|seconds|security/i.test(m) ? "Please wait a minute before asking for another code." :
            step === "code" ? "That code didn't work. Check it or ask for a new one." : `Couldn't send the code. ${m && m !== "Failed to fetch" ? `(${m})` : "Check your connection."}`, "bad", 6000);
        }
      };
      el.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
        const a = b.dataset.a;
        if (a === "back") return draw("email");
        if (a === "sync") { b.disabled = true; const ok = await pull(); toast(ok ? "Synced" : "Couldn't sync. Check your connection.", ok ? "good" : "bad"); return draw(); }
        if (a === "out") { if (!confirm("Sign out? Your progress stays on this device.")) return; signOut(); toast("Signed out"); return draw("email"); }
        if (a === "del") {
          if (!confirm("Delete your account and the progress saved online? Progress on this device stays. This can't be undone.")) return;
          try { await deleteAccount(); toast("Account deleted", "good"); draw("email"); }
          catch (e) { toast("Couldn't delete it. Check your connection and try again.", "bad"); }
        }
      }));
    };
    draw("email");
    return el;
  }

  /** Handles a sign-in link from the email (Supabase sends the player back with the session in the address). */
  async function fromLink() {
    const hs = location.hash.replace(/^#\/?/, "");
    if (!/(^|&)(access_token|error)=/.test(hs)) return false;
    const q = new URLSearchParams(hs);
    let back = "#/profile";
    try { back = localStorage.getItem("football-legacy:return") || back; } catch (e) { /* ignore */ }
    history.replaceState(null, "", location.pathname + back);
    if (q.get("error")) { setTimeout(() => toast("That sign-in link has expired. Ask for a new code below.", "bad", 4000), 600); return true; }
    try {
      const r = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, { headers: { apikey: cfg.supabaseKey, Authorization: `Bearer ${q.get("access_token")}` } });
      const user = await r.json();
      if (!r.ok) throw new Error("bad link");
      keep({ access_token: q.get("access_token"), refresh_token: q.get("refresh_token"), expires_in: +q.get("expires_in") || 3600, user });
      await pull();
      setTimeout(() => toast("Signed in. Your progress is synced.", "good"), 600);
    } catch (e) { setTimeout(() => toast("That sign-in link didn't work. Ask for a new code below.", "bad", 4000), 600); }
    return true;
  }

  return { enabled, api, fromLink, token, sendCode, verify, pull, push, schedulePush, signOut, block, user: () => session };
})();

/* Push progress a moment after it changes. */
(function () {
  const save = store.save.bind(store);
  store.save = function () { save(); if (ACCOUNT.user()) ACCOUNT.schedulePush(); };
})();

/* ---------- error reporting ---------- */
(function () {
  const cfg = window.FB_CONFIG || {};
  if (!cfg.supabaseUrl) return;
  let sent = 0;
  const seen = new Set();
  function report(message, stack) {
    message = String(message || "Unknown error").slice(0, 500);
    if (sent >= 5 || seen.has(message) || /Script error\.?$|ResizeObserver/.test(message)) return;
    seen.add(message);
    sent++;
    fetch(`${cfg.supabaseUrl}/rest/v1/errors`, {
      method: "POST", headers: { apikey: cfg.supabaseKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ message, stack: String(stack || "").slice(0, 2000), page: (location.hash || "#/").slice(0, 200), version: typeof APP_VERSION !== "undefined" ? APP_VERSION : "",
        platform: window.AndroidBridge ? "android" : "web", device: store.data && store.data.device }),
    }).catch(() => {});
  }
  window.addEventListener("error", (e) => report(e.message, e.error && e.error.stack));
  window.addEventListener("unhandledrejection", (e) => { const r = e.reason || {}; report(r.message || String(r), r.stack); });
  window.reportError = report;
})();

/* ---------- admin gate ----------
   An admin session ends after 5 minutes without activity on the admin page (see admin.js).
   The admin tools (admin.js) are not part of the app. They are fetched only after the database
   confirms the admin email on an approved network, and the database re-checks every request. */
async function openAdmin(tab) {
  app.innerHTML = "";
  let last = 0;
  try { last = Number(localStorage.getItem(ADMIN_ACTIVE_KEY)) || 0; } catch (e) { /* ignore */ }
  if (ACCOUNT.user() && last && Date.now() - last > ADMIN_IDLE_MS) ACCOUNT.signOut(); // came back after the session expired
  if (!ACCOUNT.user()) {
    app.append(h(`<h1 class="page-title">Sign in</h1>`));
    app.append(ACCOUNT.block());
    return;
  }
  app.innerHTML = skeletonPage();
  let st = null;
  try { st = await ACCOUNT.api("rpc/admin_opened", { method: "POST", body: "{}" }); } catch (e) { st = null; }
  if (!location.hash.startsWith("#/admin")) return;
  if (!st || st.admin !== true) { location.replace("#/"); return; }
  if (st.ip_ok !== true) {
    app.innerHTML = "";
    const el = h(`<div><h1 class="page-title">Access not granted</h1><div class="actions left"><button class="btn quiet small"><span>Sign out</span></button></div></div>`);
    $("button", el).onclick = () => { ACCOUNT.signOut(); location.replace("#/"); };
    app.append(el);
    return;
  }
  if (!window.ADMIN) {
    try {
      await new Promise((ok, fail) => {
        const sc = document.createElement("script");
        sc.src = `admin.js?v=${encodeURIComponent(APP_VERSION)}`;
        sc.onload = ok; sc.onerror = fail;
        document.head.append(sc);
      });
    } catch (e) { app.innerHTML = `<div class="loading">Couldn't open this page. Check your connection.</div>`; return; }
  }
  if (location.hash.startsWith("#/admin")) { markAdminActive(); window.ADMIN.render(tab); }
}
