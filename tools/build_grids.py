"""Builds web/data/grids.json from web/data/players.json.

Clubs are limited to the world's biggest clubs, plus at most ONE strong "high mid-range"
club per grid. Smaller clubs (Torino, Genoa, Udinese...) are never used.
Every square must have at least 2 real answers. Run: python tools/build_grids.py
"""
import json
import os
import random
from collections import defaultdict

ROOT = os.path.join(os.path.dirname(__file__), "..", "web", "data")
import datetime as _dt
# Matchdays up to today keep the grid they were played with (matchday 1 = 1 December 2026).
LEGACY_LAST_DAY = max(8, (_dt.date.today() - _dt.date(2026, 12, 1)).days + 1)

ELITE = {
    418: "Real Madrid", 131: "FC Barcelona", 13: "Atlético de Madrid",
    985: "Manchester United", 281: "Manchester City", 31: "Liverpool FC", 631: "Chelsea FC", 11: "Arsenal FC", 148: "Tottenham Hotspur",
    506: "Juventus FC", 5: "AC Milan", 46: "Inter Milan", 6195: "SSC Napoli", 12: "AS Roma",
    583: "Paris Saint-Germain", 27: "Bayern Munich", 16: "Borussia Dortmund",
}
HIGH_MID = {
    368: "Sevilla FC", 1049: "Valencia CF", 1050: "Villarreal CF", 398: "SS Lazio", 800: "Atalanta BC", 430: "ACF Fiorentina",
    244: "Olympique Marseille", 162: "AS Monaco", 1041: "Olympique Lyon", 762: "Newcastle United", 405: "Aston Villa",
    15: "Bayer 04 Leverkusen", 294: "SL Benfica", 720: "FC Porto", 610: "Ajax Amsterdam",
}
NATIONS = ["France", "Spain", "Brazil", "Argentina", "England", "Germany", "Italy", "Netherlands", "Portugal", "Belgium"]

data = json.load(open(os.path.join(ROOT, "players.json"), encoding="utf-8"))
old = json.load(open(os.path.join(ROOT, "grids.json"), encoding="utf-8"))
names = data["clubs"]
for cid in list(ELITE) + list(HIGH_MID):
    assert str(cid) in names, cid

club_sets, nat_sets = defaultdict(set), defaultdict(set)
for p in data["players"]:
    if p["id"] > 0 and p.get("cl"):
        for c, _, _ in p["cl"]:
            club_sets[c].add(p["id"])
        nat_sets[p["nat"]].add(p["id"])


def cell(a, b):
    sa = club_sets[a[1]] if a[0] == "c" else nat_sets[a[1]]
    sb = club_sets[b[1]] if b[0] == "c" else nat_sets[b[1]]
    return len(sa & sb)


rng = random.Random(2026)
grids, seen, tries = [], set(), 0
elite, mid = list(ELITE), list(HIGH_MID)
while sum(1 for g in grids if g["d"] <= 2) < 365 and tries < 2000000:
    tries += 1
    with_nation = rng.random() < 0.4
    n_clubs = 5 if with_nation else 6
    n_mid = 1 if rng.random() < 0.5 else 0  # never more than one mid-range club
    clubs = rng.sample(elite, n_clubs - n_mid) + rng.sample(mid, n_mid)
    rng.shuffle(clubs)
    rows = [["c", c] for c in clubs[:3]]
    cols = [["c", c] for c in clubs[3:]]
    if with_nation:
        cols.append(["n", rng.choice(NATIONS)])
    key = tuple(sorted(clubs)) + ((cols[-1][1],) if with_nation else ())
    if key in seen:
        continue
    counts = [cell(r, c) for r in rows for c in cols]
    if min(counts) < 2:
        continue
    seen.add(key)
    d = 1 if min(counts) >= 8 else 2 if min(counts) >= 4 else 3
    grids.append({"r": rows, "c": cols, "d": d, "n": counts})

order = [i for i, g in enumerate(grids) if g["d"] <= 2]
rng.shuffle(order)

# Keep the grid already being played today, so nobody's progress changes mid-day.
# Today's grid, as the live game picks it (older files had no "legacy" entry).
if old.get("legacy") and LEGACY_LAST_DAY <= old["legacy"]["until"]:
    legacy_grid = dict(old["grids"][old["legacy"]["idx"]], d=0)
else:
    n_old = len(old["order"])
    legacy_grid = dict(old["grids"][old["order"][(LEGACY_LAST_DAY - 1) % n_old]], d=0)
grids.append(legacy_grid)

out = {"grids": grids, "order": order, "legacy": {"until": LEGACY_LAST_DAY, "idx": len(grids) - 1}}
with open(os.path.join(ROOT, "grids.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
mids = sum(1 for g in grids[:-1] if any(x[0] == "c" and x[1] in HIGH_MID for x in g["r"] + g["c"]))
print(len(grids) - 1, "grids,", len(order), "daily,", mids, "with one mid-range club, tries", tries)
