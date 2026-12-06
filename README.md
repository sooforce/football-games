# Football Legacy

Daily football puzzles for people with real ball knowledge. Focused on European football, mostly the last 30 years.

**Play in the browser:** https://sooforce.github.io/football-games/
**Android app:** download the latest APK from [Releases](../../releases/latest).

## Games

Nine daily puzzles (the same for everyone, new at midnight), a weekly challenge, two endless modes, and unlimited Practice with Easy, Normal and Hard:

- **Top 10:** name the top 10 of a list (scorers, appearances, club records, record transfers, lists by nationality). 3 wrong answers and you're sent off.
- **Line-Up:** rebuild a famous starting XI, guessing each surname Wordle-style.
- **Hot & Cold:** find the secret player. Every guess is ranked by how close it is.
- **Career Path:** guess the player from his clubs, revealed one at a time.
- **Grid:** 3×3 squares, each needing a player who played for both clubs (or club and country).
- **Who Am I?:** clues appear one by one, and fewer clues means more points.
- **Transfer Trail:** guess the player from his transfer fees.
- **Kit Quiz:** name the club from its home colours and founding year.
- **Draft:** build the best XI within a budget, priced at peak market values.
- **Weekly challenge:** one hard Top 10 all week.
- **Higher or Lower** and **Speed Top 10** (60 seconds): endless runs.

Also: themed weeks, coins and a hint shop, tutorials, a profile page, friends leagues, a monthly hall of fame, live head-to-head progress, a feedback button, player profiles after every answer, 15 badges, challenge-a-friend links, animated result cards to share as images, daily and weekly leaderboards, live head-to-head rooms, and a daily reminder notification in the Android app.

## Online features

Leaderboards and head-to-head use a free Supabase project. Settings are in `web/config.js`; the database setup is in `supabase.sql` (run it once in the Supabase SQL editor).

## Project layout

- `web/`: the game (plain HTML/CSS/JS, no build step): `core.js` (shared parts), `games.js` (the seven games), `online.js` (leaderboards, head-to-head), data in `web/data/`
- `android/`: a small Android app that bundles `web/`
- `tools/build_data.py`: regenerates `web/data/` from the open datasets
- `.github/workflows/build.yml`: builds the APK as a GitHub Release and publishes the website to GitHub Pages

## Data

- Player careers and season stats: [salimt/football-datasets](https://github.com/salimt/football-datasets) (Transfermarkt-derived, seasons up to 2024/25). Lists only cover seasons where the dataset is complete (for example the Premier League from 2009/10).
- Line-ups: [StatsBomb Open Data](https://github.com/statsbomb/open-data).
- The all-time Premier League scorers list is hand-checked against published sources.

Fan-made. Not affiliated with any club, league or federation. No club badges or player photos are used.
