/* Football Legacy: About, Privacy, Terms, and the "What's new" sheet. */
"use strict";

const APP_VERSION = "2.6";
const POLICY_DATE = "11 December 2026";
const CHANGELOG = [
  ["2.6", "December 2026", [
    "New: Spectrum, a challenge between friends. Name five footballers for five secret arrows, send the link, and see who reads you best.",
    "Notifications: when a friend answers your Spectrum, challenges you or sets you a rematch, you'll hear about it (in the app, by email if you have an account, or on your next visit).",
  ]],
  ["2.5", "December 2026", [
    "The full 2025/26 season is in: new Top 10 lists, and every \"since\" list and career total now runs to 2025/26.",
    "224 more players, including the season's breakthrough names.",
    "Give up now works in every game, including in the Android app.",
    "Small fixes: the home page fits narrow phones, and shirts on the pitch show surnames in full.",
    "Enjoying the game? You can now support it with an optional donation (About page).",
  ]],
  ["2.4", "December 2026", [
    "Three new daily games: Club Legends, Who's Missing and Timeline.",
    "Coins every day you visit, and more for longer runs.",
    "My stats: your averages, best games and trends.",
    "A light theme, if you prefer it (Profile, Settings).",
    "Install the game on your iPhone or computer, straight from the website.",
    "Android: get told when a friend beats you in a league or head-to-head.",
    "New badges, including one for winning your friends league for a week.",
  ]],
  ["2.3", "December 2026", [
    "Your nickname is now yours: sign in to reserve it, and use it on your phone and computer.",
    "Guests can still play everything, and appear as a guest name like Guest 1234.",
    "Get the Android app straight from the website.",
    "Line-Up: typing a name no longer makes the screen jump.",
    "Grid: only the world's biggest clubs, with at most one other strong club per grid.",
    "Draft has been retired so we can focus on the other games.",
  ]],
  ["2.2", "December 2026", [
    "Sign in with your email to keep your progress, coins and streaks on every device.",
    "New About, Privacy policy and Terms pages.",
    "Fairer leaderboards: scores are checked, and offensive nicknames are blocked.",
    "Smoother screens, loading placeholders and a notice when you're offline.",
    "The Android app tells you when an update is available.",
  ]],
  ["2.1", "December 2026", [
    "Football Legacy: a brand new look.",
    "New games: Transfer Trail, Kit Quiz, Speed Top 10 and the Weekly challenge.",
    "Coins and hints, friends leagues, the hall of fame and live head-to-head.",
  ]],
];

function contactLine() {
  const email = (window.FB_CONFIG || {}).contactEmail;
  return email
    ? `<a href="mailto:${esc(email)}">${esc(email)}</a>`
    : `the <button class="linkbtn" data-feedback-inline>Report a problem</button> form at the bottom of any page`;
}
function infoPage(title, html) {
  app.innerHTML = "";
  const el = h(`<article class="prose"><h1 class="page-title">${esc(title)}</h1>${html}</article>`);
  el.querySelectorAll("[data-feedback-inline]").forEach((b) => (b.onclick = () => openFeedback()));
  app.append(el);
  app.append(footer());
}

function renderAbout() {
  infoPage("About Football Legacy", `
    <p class="lead">Know the game. Own the Legacy.</p>
    <p>Football Legacy is a free, fan-made set of daily football puzzles for people who really know the game: Top 10 lists, famous line-ups, career paths, transfer trails and more, with a new set every day.</p>
    <h2>Who makes it</h2>
    <p>It's built in Cyprus by sooforce, a football fan, as an independent project. It isn't affiliated with any club, league, federation or player.</p>
    <h2>Where the data comes from</h2>
    <ul>
      <li>Player careers, season stats, market values and transfers: Transfermarkt figures from the open <a href="https://github.com/salimt/football-datasets" target="_blank" rel="noopener">football-datasets</a> project, seasons up to ${lastSeason()}. The newest season comes from the open <a href="https://github.com/dcaribou/transfermarkt-datasets" target="_blank" rel="noopener">transfermarkt-datasets</a> project.</li>
      <li>Match line-ups: <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a>, plus older finals checked against published match reports.</li>
      <li>Kit colours, founding years and grounds: compiled by hand.</li>
    </ul>
    <p>Spotted a mistake? Use the report button at the bottom of any page. Every report is read.</p>
    <h2>Contact</h2>
    <p>Write to ${contactLine()}.</p>
    <h2>Support the game</h2>
    <p>Football Legacy is free, with no ads. If you enjoy it, you can help with a voluntary donation; every daily puzzle stays free either way.</p>
    <div class="actions left support-slot"></div>
    <p class="muted small">Version ${APP_VERSION}. <button class="linkbtn" data-whatsnew>What's new</button></p>
    <div class="actions"><a class="btn" href="#/privacy"><span>Privacy policy</span></a><a class="btn" href="#/terms"><span>Terms of use</span></a></div>`);
  $("[data-whatsnew]", app).onclick = () => showWhatsNew(true);
  const sb = supportButton("primary");
  if (sb) $(".support-slot", app).append(sb); else $(".support-slot", app).remove();
}

function renderPrivacy() {
  infoPage("Privacy policy", `
    <p class="muted">Last updated ${POLICY_DATE}</p>
    <p>This policy explains what Football Legacy (the website at sooforce.github.io/football-games and the Android app) collects, why, and what you can do about it. In short: no ads, no tracking cookies, no selling of data, and as little personal data as possible. Donations are optional and handled by PayPal.</p>
    <h2>Who is responsible</h2>
    <p>Football Legacy is run by sooforce, an independent developer based in Cyprus. Contact: ${contactLine()}.</p>
    <h2>What stays on your device</h2>
    <p>Your progress, stats, streaks, coins, badges, settings and nickname are saved in your browser or app storage. Clearing the app's data or your browser storage deletes them, unless you've signed in (see below).</p>
    <h2>What is sent to our online database</h2>
    <ul>
      <li><b>Nickname</b>: guests appear as an automatic name like "Guest 1234". Signed-in players choose a nickname that's reserved for their account and shown on leaderboards, leagues and head-to-heads. Please don't use your real full name.</li>
      <li><b>A random device code</b> created by the app. It doesn't identify you or your phone outside Football Legacy.</li>
      <li><b>Puzzle results</b>: points, the game and the day.</li>
      <li><b>Anonymous usage counts</b>: visits, games opened and finished, and whether you use the website or the app.</li>
      <li><b>Leagues and head-to-head rooms</b> you create or join.</li>
      <li><b>Messages you send</b> with the report button, together with the page you were on.</li>
      <li><b>Error reports</b> when something breaks: the technical error message, the page and the app version.</li>
      <li><b>If you sign in</b>: your email address, and a copy of your progress so it can sync between devices.</li>
    </ul>
    <p>We don't store your IP address, location, contacts or device identifiers in our database.</p>
    <h2>Why we use it</h2>
    <p>To run the leaderboards, leagues, head-to-heads and sign-in; to fix bugs and wrong puzzle answers; to understand which games people enjoy; and to keep the game fair (for example, hiding offensive nicknames). The legal basis is our legitimate interest in running the game you chose to play, and your consent when you sign in or send a message.</p>
    <h2>Friend notifications</h2>
    <p>When a friend challenges you, answers your challenge or beats you, we keep a short message for you in a private inbox for 14 days. The Android app checks it in the background (you can turn this off in Settings). If you have an account and don't use the app, we also email you; you can turn those emails off in Profile.</p>
    <h2>Who handles it</h2>
    <p>We use a small number of trusted service providers to host the website and app downloads, run the database and sign-in, keep backups and protect sign-in from automated abuse. They only process data to provide these services to us, under their own privacy and security terms. We don't sell your data or share it with anyone else.</p>
    <h2>If you donate</h2>
    <p>Donations are handled by PayPal on its own site; we never see your card or bank details. PayPal shares your name, email address and the amount with us so we can see who donated, and we keep that only for our records and tax purposes. PayPal's privacy policy applies to the payment.</p>
    <h2>How long we keep it</h2>
    <p>Results and usage counts are kept while the game runs, because leaderboards and the hall of fame show history. Error reports and messages are kept until they've been dealt with. Synced progress is kept until you delete it or ask us to.</p>
    <h2>Your rights</h2>
    <p>You can ask to see, correct or delete data linked to your nickname, device code or email, or object to how it's used. Signed-in players can delete their synced progress straight away from the Profile page. For anything else, contact ${contactLine()}. You can also complain to your data protection authority; in Cyprus that's the Commissioner for Personal Data Protection.</p>
    <h2>Children</h2>
    <p>Football Legacy is a general-audience game. If you're under the age at which you can consent to online services in your country, ask a parent or guardian before signing in or sending messages.</p>
    <h2>Changes</h2>
    <p>If this policy changes, the date at the top changes too, and big changes are announced in the "What's new" notes.</p>`);
}

function renderTerms() {
  infoPage("Terms of use", `
    <p class="muted">Last updated ${POLICY_DATE}</p>
    <p>By playing Football Legacy you agree to these terms. They're short on purpose.</p>
    <h2>The game</h2>
    <p>Football Legacy is free to play. It's an independent fan project and isn't affiliated with, endorsed by or connected to any club, league, federation or player. Club and player names are used only to refer to them.</p>
    <h2>Accuracy</h2>
    <p>Puzzles are built from public football data and checked carefully, but mistakes happen. Stats cover the periods stated in each puzzle. If you find an error, please report it; we'll fix it, but we can't guarantee every answer is perfect.</p>
    <h2>Fair play</h2>
    <ul>
      <li>Don't cheat, automate play, or send fake scores to the leaderboards.</li>
      <li>Choose a nickname that isn't offensive, hateful or pretending to be someone else.</li>
      <li>Don't misuse the report button, leagues or head-to-head rooms.</li>
    </ul>
    <p>We may hide nicknames, remove scores or block devices that break these rules.</p>
    <h2>Donations</h2>
    <p>You can support Football Legacy with a voluntary donation through PayPal. Donations are gifts: they don't buy coins, features or any other benefit, and they aren't refundable except where the law requires. PayPal's own terms apply to the payment.</p>
    <h2>Coins</h2>
    <p>Coins are a free in-game currency for hints. They have no money value and can't be bought, sold or exchanged.</p>
    <h2>Availability</h2>
    <p>We try to keep the game running smoothly, but it's provided "as is", without guarantees, and features may change or stop. To the extent the law allows, we aren't liable for any loss from using the game.</p>
    <h2>Privacy</h2>
    <p>How we handle data is explained in the <a href="#/privacy">Privacy policy</a>.</p>
    <h2>Contact</h2>
    <p>Questions about these terms: ${contactLine()}.</p>`);
}

/** Shows the latest changes once after an update (not on a first visit). */
function showWhatsNew(force) {
  const seen = store.data.lastVersion;
  store.data.lastVersion = APP_VERSION;
  store.save();
  if (!force && (!seen || seen === APP_VERSION)) return;
  const [ver, when, items] = CHANGELOG[0];
  sheet(`<div class="head"><div><h2>What's new in ${esc(ver)}</h2><p>${esc(when)}</p></div><button class="close" aria-label="Close">${I.close}</button></div>
    <ul class="whatsnew">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <div class="actions" style="justify-content:center"><button class="btn primary close-btn"><span>Let's play</span></button></div>`);
  const b = $("#modal .close-btn");
  if (b) b.onclick = () => { $("#modal").hidden = true; $("#modal").innerHTML = ""; };
}
