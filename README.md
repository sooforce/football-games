# Football Legacy

Daily football puzzles for people with real ball knowledge. Focused on European football, mostly the last 30 years.

**Play in the browser:** https://sooforce.github.io/football-games/
**Android app:** download the latest APK from [Releases](../../releases/latest).

## Games

Eleven daily puzzles (the same for everyone, new at midnight Cyprus time), a weekly challenge, two endless modes, and unlimited Practice with Easy, Normal and Hard:

- **Top 10:** name the top 10 of a list (scorers, appearances, record transfers, lists by nationality). 3 wrong answers and you're sent off.
- **Club Legends:** a big club's top 10 for goals or appearances.
- **Line-Up:** rebuild a famous starting XI, guessing each surname Wordle-style.
- **Who's Missing:** a famous XI with one player hidden; name him in 3 tries.
- **Hot & Cold:** find the secret player. Every guess is ranked by how close it is.
- **Career Path:** guess the player from his clubs, revealed one at a time.
- **Grid:** 3×3 squares, each needing a player who played for both clubs (or club and country). Top clubs only.
- **Who Am I?:** clues appear one by one, and fewer clues means more points.
- **Transfer Trail:** guess the player from his transfer fees.
- **Timeline:** put five moments (big transfers, first seasons at top clubs) in order.
- **Kit Quiz:** name the club from its home colours and founding year.
- **Weekly challenge:** one hard Top 10 all week.
- **Higher or Lower** and **Speed Top 10** (60 seconds): endless runs.

Also: optional email sign-in (code, no password) with progress sync and reserved nicknames, guests as "Guest 1234", daily visit coins and a hint shop, themed weeks, tutorials, profile and My stats pages, dark and light themes, friends leagues with a weekly winner badge, a monthly hall of fame, live head-to-head rooms, challenge links, animated result cards, daily and weekly leaderboards, an install option for iPhone and computers, and in the Android app daily reminders, friend alerts and one-tap updates.

## Online features

Leaderboards, accounts and head-to-head use a Supabase project. Settings are in `web/config.js`; the database setup is in `supabase.sql` (run each new section once in the Supabase SQL editor, one line per statement). Admin tools live at `#/admin` (approved admin email and network only).

## Project layout

- `web/`: the game (plain HTML/CSS/JS, no build step): `core.js` (shared parts), `games.js`, `games2.js`, `games3.js` (the games), `online.js` (leaderboards, leagues, head-to-head), `account.js` (sign-in, sync, nicknames), `admin.js` (loaded only for the admin), `info.js` (About, Privacy, Terms), data in `web/data/`
- `android/`: a small Android app that bundles `web/`
- `tools/`: `build_data.py`, `build_grids.py`, `build_legends.py` and `fetch_tm_season.py` regenerate `web/data/` from the open datasets
- `tests/smoke.py`: plays every game in a real browser; runs before every release
- `.github/workflows/`: build and publish (tests, APK release, website), yearly data refresh, monthly encrypted database backup

## Data

- Player careers and season stats: [salimt/football-datasets](https://github.com/salimt/football-datasets) (Transfermarkt-derived, up to 2024/25) and [dcaribou/transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (2025/26). Lists only cover seasons where the dataset is complete (for example the Premier League from 2009/10).
- Line-ups: [StatsBomb Open Data](https://github.com/statsbomb/open-data).
- The all-time Premier League scorers list is hand-checked against published sources.

Fan-made. Not affiliated with any club, league or federation. No club badges or player photos are used.
