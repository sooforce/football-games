# Football Brain ⚽🧠

Daily football puzzles for people with real ball knowledge. Focused on European football, mostly the last 30 years.

**Play in the browser:** https://sooforce.github.io/football-games/
**Android app:** download the latest APK from [Releases](../../releases/latest).

## Games

- **🔟 Top 10:** name the top 10 of a football list (top scorers, most appearances, club records). 3 wrong answers and you're out.
- **📋 Line-Up:** rebuild a famous starting XI (Champions League finals, World Cup and Euro knockouts, El Clásicos). Each player is a mini Wordle on his surname, with 6 tries.
- **🔥 Hot & Cold:** find the secret player. Every guess gets a rank showing how close you are. Team-mates, the same nation, position, age and clubs make you hotter.

Every game has a **Daily** puzzle (the same for everyone, new at midnight) and unlimited **Practice**. Streaks and stats are saved on your device, and results can be shared as emoji grids.

## Project layout

- `web/`: the game (plain HTML/CSS/JS, no build step) and its data in `web/data/`
- `android/`: a small Android app that bundles `web/`
- `tools/build_data.py`: regenerates `web/data/` from the open datasets
- `.github/workflows/build.yml`: builds the APK as a GitHub Release and publishes the website to GitHub Pages

## Data

- Player careers and season stats: [salimt/football-datasets](https://github.com/salimt/football-datasets) (Transfermarkt-derived, seasons up to 2024/25). Lists only cover seasons where the dataset is complete (for example the Premier League from 2009/10).
- Line-ups: [StatsBomb Open Data](https://github.com/statsbomb/open-data).
- The all-time Premier League scorers list is hand-checked against published sources.

Fan-made. Not affiliated with any club, league or federation. No club badges or player photos are used.
