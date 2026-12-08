"""Builds web/data/legends.json: Club Legends lists (a club's top 10 for goals and appearances).

Uses the same open Transfermarkt-derived data as build_data.py. Counts start where the
dataset covers each competition completely, so every list says its time span.
Run: python tools/build_legends.py --perf player_performances.csv
"""
import argparse
import json
import os
import random

import pandas as pd

OUT = os.path.join(os.path.dirname(__file__), "..", "web", "data")
LEAGUES = {"GB1": "Premier League", "ES1": "La Liga", "IT1": "Serie A", "L1": "Bundesliga", "FR1": "Ligue 1"}
FULL_FROM = {"GB1": 2009, "ES1": 2007, "IT1": 2012, "L1": 2013, "FR1": 2014, "CL": 2010}
CLUBS = {  # club id: (short name, home league)
    418: ("Real Madrid", "ES1"), 131: ("Barcelona", "ES1"), 13: ("Atlético Madrid", "ES1"), 368: ("Sevilla", "ES1"), 1049: ("Valencia", "ES1"), 1050: ("Villarreal", "ES1"),
    985: ("Manchester United", "GB1"), 281: ("Manchester City", "GB1"), 31: ("Liverpool", "GB1"), 631: ("Chelsea", "GB1"), 11: ("Arsenal", "GB1"), 148: ("Tottenham", "GB1"),
    762: ("Newcastle United", "GB1"), 405: ("Aston Villa", "GB1"),
    506: ("Juventus", "IT1"), 5: ("AC Milan", "IT1"), 46: ("Inter", "IT1"), 6195: ("Napoli", "IT1"), 12: ("Roma", "IT1"), 398: ("Lazio", "IT1"), 800: ("Atalanta", "IT1"),
    27: ("Bayern Munich", "L1"), 16: ("Borussia Dortmund", "L1"), 15: ("Bayer Leverkusen", "L1"),
    583: ("Paris Saint-Germain", "FR1"), 244: ("Marseille", "FR1"), 162: ("Monaco", "FR1"), 1041: ("Lyon", "FR1"),
}


def season_start(s):
    y = int(s[:2])
    return y + (1900 if y > 50 else 2000)


def label(y):
    return f"{y}/{str(y + 1)[2:]}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--perf", required=True)
    ap.add_argument("--last", type=int, default=0, help="start year of the last complete season (default: from meta.json)")
    a = ap.parse_args()
    if not a.last:
        try:
            a.last = json.load(open(os.path.join(OUT, "meta.json")))["last_season"]
        except (OSError, KeyError, ValueError):
            a.last = 2024
    known = {p["id"] for p in json.load(open(os.path.join(OUT, "players.json"), encoding="utf-8"))["players"]}
    perf = pd.read_csv(a.perf, usecols=["player_id", "season_name", "competition_id", "team_id", "goals", "nb_on_pitch"])
    perf = perf[perf.competition_id.isin(list(LEAGUES) + ["CL"]) & perf.team_id.isin(CLUBS)].copy()
    perf["year"] = perf.season_name.map(season_start)
    perf = perf[perf.year <= a.last]
    perf["goals"] = perf.goals.fillna(0).astype(int)

    lists, skipped = [], 0

    def add(title, sub, df, col, unit, d):
        nonlocal skipped
        g = df.groupby("player_id")[col].sum().sort_values(ascending=False)
        if len(g) < 11 or g.iloc[9] == g.iloc[10] or g.iloc[9] <= 0:
            skipped += 1
            return
        top = g.head(10)
        if not all(int(pid) in known for pid in top.index):
            skipped += 1
            return
        rows, rank, prev = [], 0, None
        for i, (pid, v) in enumerate(top.items()):
            if v != prev:
                rank, prev = i + 1, v
            rows.append({"id": int(pid), "rank": rank, "value": int(v)})
        lists.append({"title": title, "sub": sub, "unit": unit, "kind": "goals" if col == "goals" else "apps", "d": d, "answers": rows})

    for tid, (name, lg) in CLUBS.items():
        start = FULL_FROM[lg]
        span = f"{label(start)} to {label(a.last)}"
        dom = perf[(perf.team_id == tid) & (perf.competition_id == lg) & (perf.year >= start)]
        add(f"{name}: most {LEAGUES[lg]} goals", f"Since {label(start)} ({span})", dom, "goals", "goals", 1)
        add(f"{name}: most {LEAGUES[lg]} appearances", f"Since {label(start)} ({span})", dom, "nb_on_pitch", "apps", 2)
        cl = perf[(perf.team_id == tid) & (perf.competition_id == "CL") & (perf.year >= FULL_FROM["CL"])]
        if cl.year.nunique() >= 8:
            cspan = f"{label(FULL_FROM['CL'])} to {label(a.last)}"
            add(f"{name}: most Champions League goals", f"Since {label(FULL_FROM['CL'])} ({cspan}), qualifiers included", cl, "goals", "goals", 2)
            add(f"{name}: most Champions League appearances", f"Since {label(FULL_FROM['CL'])} ({cspan}), qualifiers included", cl, "nb_on_pitch", "apps", 3)

    order = [i for i, l in enumerate(lists) if l["d"] <= 2]
    random.Random(1907).shuffle(order)
    with open(os.path.join(OUT, "legends.json"), "w", encoding="utf-8") as f:
        json.dump({"lists": lists, "order": order}, f, ensure_ascii=False, separators=(",", ":"))
    print(len(lists), "lists,", len(order), "daily,", skipped, "skipped")


if __name__ == "__main__":
    main()
