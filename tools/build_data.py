"""
Builds the game data for Ball Knowledge from open datasets.

Sources
- Player careers and season stats: github.com/salimt/football-datasets (Transfermarkt-derived)
- Match line-ups: github.com/statsbomb/open-data (StatsBomb Open Data)

Usage
    python3 tools/build_data.py --tm /path/to/transfermarkt --perf player_performances.csv --sb /path/to/statsbomb_cache

Writes JSON files into web/data/.
"""
import argparse
import json
import os
import random
import re
import unicodedata
import urllib.request
from collections import defaultdict

import pandas as pd

OUT = os.path.join(os.path.dirname(__file__), "..", "web", "data")
LAST_SEASON = 2024  # 2024/25 is the last complete season in the data

LEAGUES = {
    "GB1": "Premier League",
    "ES1": "La Liga",
    "IT1": "Serie A",
    "L1": "Bundesliga",
    "FR1": "Ligue 1",
}
# First season (start year) from which the dataset covers each competition fully.
# Checked by comparing total goals per season with the real totals.
FULL_FROM = {"GB1": 2009, "ES1": 2007, "IT1": 2012, "L1": 2013, "FR1": 2014, "CL": 2010}
ALL_COMPS = list(LEAGUES) + ["CL", "EL", "NL1", "PO1"]

SB_BASE = "https://raw.githubusercontent.com/statsbomb/open-data/master/data/"


def season_start(s: str) -> int:
    y = int(s[:2])
    return y + (1900 if y > 50 else 2000)


def season_label(y: int) -> str:
    return f"{y}/{str(y + 1)[2:]}"


def clean_name(n: str) -> str:
    return re.sub(r"\s*\(\d+\)\s*$", "", str(n)).strip()


def fold(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return s.replace("ø", "o").replace("Ø", "O").replace("ß", "ss").replace("ł", "l").replace("đ", "d").replace("æ", "ae")


def pos_group(main: str, detail: str) -> str:
    m = str(main)
    if m.startswith("Goal"):
        return "GK"
    if m.startswith("Def"):
        return "DEF"
    if m.startswith("Mid"):
        return "MID"
    if m.startswith("Att"):
        return "FWD"
    return "MID"


def short_pos(detail: str) -> str:
    d = str(detail).split(" - ")[-1]
    table = {
        "Goalkeeper": "GK", "Centre-Back": "CB", "Left-Back": "LB", "Right-Back": "RB",
        "Defensive Midfield": "DM", "Central Midfield": "CM", "Attacking Midfield": "AM",
        "Left Midfield": "LM", "Right Midfield": "RM", "Left Winger": "LW", "Right Winger": "RW",
        "Centre-Forward": "CF", "Second Striker": "SS",
    }
    return table.get(d, d[:3].upper() if d and d != "nan" else "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tm", required=True)
    ap.add_argument("--perf", required=True)
    ap.add_argument("--sb", required=True)
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)

    prof = pd.read_csv(
        os.path.join(a.tm, "player_profiles/player_profiles.csv"),
        usecols=["player_id", "player_name", "date_of_birth", "citizenship", "main_position", "position"],
    ).set_index("player_id")
    perf = pd.read_csv(
        a.perf,
        usecols=["player_id", "season_name", "competition_id", "team_id", "team_name", "goals",
                 "nb_on_pitch", "clean_sheets", "minutes_played"],
    )
    perf = perf[perf.competition_id.isin(ALL_COMPS)].copy()
    perf["year"] = perf.season_name.map(season_start)
    perf = perf[(perf.year >= 1992) & (perf.year <= LAST_SEASON)]
    perf["goals"] = perf.goals.fillna(0).astype(int)
    perf["clean_sheets"] = perf.clean_sheets.fillna(0).astype(int)
    perf = perf[perf.player_id.isin(prof.index)]

    # ---------- Clubs ----------
    club_names = (
        perf.groupby("team_id").team_name.agg(lambda s: s.value_counts().index[0]).to_dict()
    )

    # ---------- Player pool ----------
    recent = perf[perf.year >= 1995]
    top5 = recent[recent.competition_id.isin(LEAGUES)]
    apps_top5 = top5.groupby("player_id").nb_on_pitch.sum()
    apps_cl = recent[recent.competition_id == "CL"].groupby("player_id").nb_on_pitch.sum()
    goals_all = recent[recent.competition_id.isin(list(LEAGUES) + ["CL"])].groupby("player_id").goals.sum()
    fame = (apps_top5.reindex(prof.index, fill_value=0)
            + 3 * apps_cl.reindex(prof.index, fill_value=0)
            + goals_all.reindex(prof.index, fill_value=0))
    pool_ids = set(fame[(apps_top5.reindex(prof.index, fill_value=0) >= 90)
                        | (apps_cl.reindex(prof.index, fill_value=0) >= 20)].index)

    # ---------- Top 10 lists ----------
    top10 = []
    answer_ids = set()

    def add_list(title, sub, df, col, unit, min_apps=0, kind="goals"):
        g = df.groupby("player_id").agg(v=(col, "sum"), apps=("nb_on_pitch", "sum"))
        g = g[g.apps >= min_apps].sort_values("v", ascending=False)
        if len(g) < 11:
            return
        tenth, eleventh = g.v.iloc[9], g.v.iloc[10]
        if tenth == eleventh or tenth <= 0:
            return  # tie at the cut-off: no clean top 10
        rows = []
        rank = 0
        prev = None
        for i, (pid, r) in enumerate(g.head(10).iterrows()):
            if r.v != prev:
                rank = i + 1
                prev = r.v
            rows.append({"id": int(pid), "rank": rank, "value": int(r.v)})
            answer_ids.add(int(pid))
        top10.append({"title": title, "sub": sub, "unit": unit, "kind": kind, "answers": rows})

    for code, lname in LEAGUES.items():
        start = FULL_FROM[code]
        span = f"{season_label(start)} to {season_label(LAST_SEASON)}"
        lg = perf[(perf.competition_id == code) & (perf.year >= start)]
        add_list(f"Most {lname} goals since {season_label(start)}", span, lg, "goals", "goals")
        add_list(f"Most {lname} appearances since {season_label(start)}", span, lg, "nb_on_pitch", "apps", kind="apps")
        gk = lg[lg.player_id.isin(prof[prof.main_position.astype(str).str.startswith("Goal")].index)]
        add_list(f"Most {lname} clean sheets since {season_label(start)}", span, gk, "clean_sheets", "clean sheets", kind="cs")
        # Single seasons
        for y in range(start, LAST_SEASON + 1):
            s = lg[lg.year == y]
            add_list(f"Top {lname} scorers in {season_label(y)}", "Goals in that league season", s, "goals", "goals")
        # Clubs: the 6 clubs with most seasons in the league over the span
        club_rank = lg.groupby("team_id").year.nunique().sort_values(ascending=False)
        big = lg.groupby("team_id").goals.sum().reindex(club_rank[club_rank >= 12].index).sort_values(ascending=False).head(8)
        for tid in big.index:
            s = lg[lg.team_id == tid]
            cname = club_names[tid]
            add_list(f"{cname}: most {lname} goals since {season_label(start)}", span, s, "goals", "goals")
            add_list(f"{cname}: most {lname} appearances since {season_label(start)}", span, s, "nb_on_pitch", "apps", kind="apps")

    cl = perf[(perf.competition_id == "CL") & (perf.year >= FULL_FROM["CL"])]
    span = f"{season_label(FULL_FROM['CL'])} to {season_label(LAST_SEASON)}"
    add_list(f"Most Champions League goals since {season_label(FULL_FROM['CL'])}", span, cl, "goals", "goals")
    add_list(f"Most Champions League appearances since {season_label(FULL_FROM['CL'])}", span, cl, "nb_on_pitch", "apps", kind="apps")
    for y in range(FULL_FROM["CL"], LAST_SEASON + 1):
        add_list(f"Top Champions League scorers in {season_label(y)}", "Goals in that season's competition, qualifiers included", cl[cl.year == y], "goals", "goals")

    # Five big leagues combined
    big5 = perf[perf.competition_id.isin(LEAGUES) & (perf.year >= 2014)]
    add_list("Most goals in Europe's big five leagues since 2014/15", f"2014/15 to {season_label(LAST_SEASON)}", big5, "goals", "goals")

    # Hand-checked all-time lists (players missing from the dataset get negative ids)
    manual_players = []
    man = json.load(open(os.path.join(os.path.dirname(__file__), "manual_top10.json")))
    for mp in man["extra_players"]:
        manual_players.append(mp)
    for lst in man["lists"]:
        top10.append(lst)
        for r in lst["answers"]:
            if r["id"] > 0:
                answer_ids.add(r["id"])

    # ---------- Line-ups (StatsBomb) ----------
    os.makedirs(a.sb, exist_ok=True)

    def sb_get(path):
        cache = os.path.join(a.sb, path.replace("/", "_"))
        if not os.path.exists(cache):
            with urllib.request.urlopen(SB_BASE + path) as r:
                open(cache, "wb").write(r.read())
        return json.load(open(cache))

    comps = sb_get("competitions.json")
    matches = []
    for c in comps:
        if c["competition_gender"] != "male":
            continue
        cid, sid = c["competition_id"], c["season_id"]
        if cid not in (16, 43, 55, 11, 2, 9):
            continue
        if cid == 43 and c["season_name"] not in ("2018", "2022"):
            continue
        for m in sb_get(f"matches/{cid}/{sid}.json"):
            stage = m["competition_stage"]["name"]
            home, away = m["home_team"]["home_team_name"], m["away_team"]["away_team_name"]
            date = m["match_date"]
            pick = False
            if cid == 16 and stage == "Final" and int(date[:4]) >= 2004:
                pick = True
            elif cid in (43, 55) and stage in ("Final", "Semi-finals", "Quarter-finals"):
                pick = True
            elif cid == 11 and {home, away} == {"Barcelona", "Real Madrid"}:
                pick = True
            elif cid == 2 and c["season_name"] == "2003/2004" and "Arsenal" in (home, away) and date in ("2004-05-15", "2004-04-09", "2004-02-28"):
                pick = True
            elif cid == 2 and c["season_name"] == "2015/2016" and "Leicester City" in (home, away) and date in ("2016-02-06", "2016-05-07", "2016-03-14"):
                pick = True
            elif cid == 9 and c["season_name"] == "2023/2024" and "Bayer Leverkusen" in (home, away) and date in ("2024-02-10", "2024-04-14", "2024-05-18"):
                pick = True
            if pick:
                matches.append((c, m))

    POS_XY = {  # StatsBomb position id -> (x across 0..100, y up from own goal 0..100); rows 14+ apart so shirts never overlap
        1: (50, 8), 2: (86, 27), 3: (68, 22), 4: (50, 22), 5: (32, 22), 6: (14, 27),
        7: (88, 42), 8: (12, 42), 9: (66, 37), 10: (50, 37), 11: (34, 37),
        12: (87, 54), 13: (68, 51), 14: (50, 51), 15: (32, 51), 16: (13, 54),
        17: (84, 72), 18: (70, 65), 19: (50, 65), 20: (30, 65), 21: (16, 72),
        22: (66, 86), 23: (50, 87), 24: (34, 86), 25: (50, 77),
    }
    lineups = []
    for c, m in matches:
        lu = sb_get(f"lineups/{m['match_id']}.json")
        comp = {16: "Champions League final", 43: "World Cup", 55: "Euro", 11: "La Liga", 2: "Premier League", 9: "Bundesliga"}[c["competition_id"]]
        stage = m["competition_stage"]["name"]
        if c["competition_id"] in (43, 55):
            comp = f"{comp} {c['season_name']} {stage.lower().rstrip('s') if stage != 'Final' else 'final'}"
            comp = comp.replace("quarter-final", "quarter-final").replace("semi-final", "semi-final")
        for team in lu:
            if c["competition_id"] in (2, 9) and team["team_name"] not in ("Arsenal", "Leicester City", "Bayer Leverkusen"):
                continue
            xi = []
            for p in team["lineup"]:
                start = [q for q in p.get("positions", []) if q.get("start_reason") == "Starting XI"]
                if not start:
                    continue
                pid = start[0]["position_id"]
                disp = p.get("player_nickname") or p["player_name"]
                xi.append({
                    "name": disp,
                    "full": p["player_name"],
                    "num": p.get("jersey_number"),
                    "country": (p.get("country") or {}).get("name", ""),
                    "pos": start[0]["position"],
                    "xy": POS_XY.get(pid, (50, 50)),
                })
            if len(xi) != 11:
                continue
            opp = m["away_team"]["away_team_name"] if team["team_name"] == m["home_team"]["home_team_name"] else m["home_team"]["home_team_name"]
            lineups.append({
                "team": team["team_name"],
                "opponent": opp,
                "score": f"{m['home_team']['home_team_name']} {m['home_score']}–{m['away_score']} {m['away_team']['away_team_name']}",
                "date": m["match_date"],
                "comp": comp,
                "xi": sorted(xi, key=lambda r: (r["xy"][1], r["xy"][0])),
            })
    lineups.sort(key=lambda l: l["date"])

    # ---------- Players ----------
    keep = pool_ids | answer_ids
    rows = perf[perf.player_id.isin(keep) & perf.competition_id.isin(list(LEAGUES) + ["NL1", "PO1"])]
    club_seasons = rows.groupby("player_id").apply(
        lambda d: sorted({(int(t), int(y)) for t, y in zip(d.team_id, d.year)}), include_groups=False
    ).to_dict()
    leagues_of = rows.groupby("player_id").competition_id.agg(lambda s: sorted(set(s))).to_dict()

    used_clubs = set()
    players = []
    for pid in sorted(keep, key=lambda i: -fame.get(i, 0)):
        pr = prof.loc[pid]
        cs = club_seasons.get(pid, [])
        # Compact career: club id -> [first, last] season
        span = defaultdict(lambda: [9999, 0])
        for t, y in cs:
            span[t][0] = min(span[t][0], y)
            span[t][1] = max(span[t][1], y)
            used_clubs.add(t)
        dob = str(pr.date_of_birth)
        nat = str(pr.citizenship).split("  ")[0].strip() if str(pr.citizenship) != "nan" else ""
        name = clean_name(pr.player_name)
        players.append({
            "id": int(pid),
            "n": name,
            "f": fold(name).lower() if fold(name) != name else None,
            "nat": nat,
            "pos": pos_group(pr.main_position, pr.position),
            "p2": short_pos(pr.position),
            "by": int(dob[:4]) if dob[:4].isdigit() else None,
            "cl": [[t, s[0], s[1]] for t, s in sorted(span.items(), key=lambda kv: kv[1][0])],
            "lg": leagues_of.get(pid, []),
            "fm": int(fame.get(pid, 0)),
        })
    players.extend(manual_players)
    for p in players:
        if p.get("f", 0) is None:
            del p["f"]

    clubs = {int(t): club_names[t] for t in used_clubs}

    # Hot & Cold secrets: famous players from the last 30 years with data for most of their career
    cand = [p for p in players if p["fm"] >= 650 and p["by"] and p["by"] >= 1970 and p["cl"]]
    secrets = [p["id"] for p in cand]
    rnd = random.Random(2026)
    rnd.shuffle(secrets)
    # Daily puzzles use the well-known lists; every list is available in Practice.
    famous = ("Manchester City", "Liverpool", "Arsenal", "Chelsea", "Tottenham", "Manchester United",
              "Barcelona", "Real Madrid", "Atlético", "Juventus", "Inter", "AC Milan", "Napoli", "Roma",
              "Bayern", "Dortmund", "Paris")
    def core(t):
        if ":" not in t["title"]:
            return True
        return t["title"].split(":")[0].startswith(famous) or any(f in t["title"].split(":")[0] for f in famous)
    order10 = [i for i, t in enumerate(top10) if core(t)]
    rnd.shuffle(order10)
    orderLU = list(range(len(lineups)))
    rnd.shuffle(orderLU)

    def dump(name, obj):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")

    dump("players.json", {"players": players, "clubs": clubs})
    dump("top10.json", {"lists": top10, "order": order10})
    dump("lineups.json", {"lineups": lineups, "order": orderLU})
    dump("hotcold.json", {"secrets": secrets})
    print(len(players), "players,", len(top10), "top-10 lists,", len(lineups), "line-ups,", len(secrets), "secrets")


if __name__ == "__main__":
    main()
