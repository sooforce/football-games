"""Adds newer seasons from transfermarkt-datasets (github.com/dcaribou/transfermarkt-datasets).

Downloads its per-game appearances and turns them into the same per-season rows as the main
dataset (player, season, competition, club, goals, appearances, clean sheets, minutes), for the
big-five leagues and the Champions League. Output: tools/data/tm_recent_perf.csv
Run: python tools/fetch_tm_season.py --from 2025
"""
import argparse
import os

import pandas as pd

BASE = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
COMPS = ["GB1", "ES1", "IT1", "L1", "FR1", "CL", "EL"]
OUT = os.path.join(os.path.dirname(__file__), "data", "tm_recent_perf.csv")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="first", type=int, default=2025, help="first season (start year) to take")
    ap.add_argument("--dir", default=BASE, help="folder or address holding games.csv.gz and appearances.csv.gz")
    a = ap.parse_args()
    src = a.dir
    games = pd.read_csv(f"{src}/games.csv.gz", usecols=["game_id", "competition_id", "season", "home_club_id", "away_club_id",
                                                         "home_club_goals", "away_club_goals", "home_club_name", "away_club_name"])
    games = games[games.competition_id.isin(COMPS) & (games.season >= a.first)]
    apps = pd.read_csv(f"{src}/appearances.csv.gz", usecols=["game_id", "player_id", "player_club_id", "goals", "minutes_played"])
    df = apps.merge(games, on="game_id")
    home = df.player_club_id == df.home_club_id
    df["conceded"] = df.away_club_goals.where(home, df.home_club_goals)
    df["team_name"] = df.home_club_name.where(home, df.away_club_name)
    df["clean"] = (df.conceded == 0).astype(int)
    out = df.groupby(["player_id", "season", "competition_id", "player_club_id"]).agg(
        team_name=("team_name", "first"), goals=("goals", "sum"), nb_on_pitch=("game_id", "count"),
        clean_sheets=("clean", "sum"), minutes_played=("minutes_played", "sum")).reset_index()
    out["season_name"] = out.season.map(lambda y: f"{str(y)[2:]}/{str(y + 1)[2:]}")
    out = out.rename(columns={"player_club_id": "team_id"})[["player_id", "season_name", "competition_id", "team_id", "team_name", "goals", "nb_on_pitch", "clean_sheets", "minutes_played"]]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.to_csv(OUT, index=False)
    summary = df.groupby(["season", "competition_id"]).agg(games=("game_id", "nunique"), goals=("goals", "sum"))
    print(summary.to_string())
    print(len(out), "rows written to", OUT)


if __name__ == "__main__":
    main()
