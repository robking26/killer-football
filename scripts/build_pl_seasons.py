#!/usr/bin/env python3
"""
build_pl_seasons.py — turn the scraped data/pl_season_stats.csv (from
fbref_pl_seasons.py) into game-ready season data:

  • public/data/pl-seasons.json   — per player: seasons[], per-club splits
                                     (goals/assists/apps), per-season rows, totals.
  • (optional) folds `seasons` + `firstSeason`/`lastSeason` into your existing
    public/data/players.json so era/decade packs work, matching by name.

Usage:
    python scripts/build_pl_seasons.py            # build pl-seasons.json
    python scripts/build_pl_seasons.py --merge    # also enrich players.json
"""
import argparse, csv, json, os, unicodedata
from collections import defaultdict

HERE = os.path.dirname(__file__)
CSV_IN = os.path.join(HERE, "..", "data", "pl_season_stats.csv")
SEASONS_OUT = os.path.join(HERE, "..", "public", "data", "pl-seasons.json")
PLAYERS = os.path.join(HERE, "..", "public", "data", "players.json")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    for a, b in (("ø", "o"), ("æ", "ae"), ("å", "a"), ("ð", "d"), ("þ", "th"),
                 ("ß", "ss"), ("ł", "l"), ("đ", "d")):
        s = s.replace(a, b)
    return "".join(c for c in s if c.isalnum() or c == " ").strip()


def num(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def start_year(season: str) -> int:
    try:
        return int(season.split("-")[0])
    except (ValueError, IndexError):
        return 0


def build():
    if not os.path.exists(CSV_IN):
        raise SystemExit(f"Missing {CSV_IN} — run fbref_pl_seasons.py first.")

    by_player = {}
    with open(CSV_IN, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            key = r.get("fbref_id") or norm(r["player"])
            p = by_player.setdefault(key, {
                "id": r.get("fbref_id") or key,
                "name": r["player"],
                "nationality": r.get("nationality", ""),
                "position": r.get("position", ""),
                "seasons": set(),
                "clubs": set(),
                "perClub": defaultdict(lambda: {"apps": 0, "goals": 0, "assists": 0}),
                "perSeason": [],
                "plGoals": 0, "plAssists": 0, "plApps": 0,
            })
            season, squad = r["season"], r.get("squad", "")
            g, a, mp = num(r["goals"]), num(r["assists"]), num(r["mp"])
            p["seasons"].add(season)
            if squad:
                p["clubs"].add(squad)
                c = p["perClub"][squad]
                c["apps"] += mp; c["goals"] += g; c["assists"] += a
            p["perSeason"].append({"season": season, "club": squad, "apps": mp,
                                    "goals": g, "assists": a,
                                    "yellow": num(r["yellow"]), "red": num(r["red"])})
            p["plGoals"] += g; p["plAssists"] += a; p["plApps"] += mp

    players = []
    for p in by_player.values():
        seasons = sorted(p["seasons"])
        players.append({
            "id": p["id"], "name": p["name"], "nationality": p["nationality"],
            "position": p["position"],
            "seasons": seasons,
            "firstSeason": start_year(seasons[0]) if seasons else 0,
            "lastSeason": start_year(seasons[-1]) if seasons else 0,
            "seasonCount": len(seasons),
            "clubs": sorted(p["clubs"]),
            "perClub": p["perClub"],
            "perSeason": sorted(p["perSeason"], key=lambda x: x["season"]),
            "plGoals": p["plGoals"], "plAssists": p["plAssists"], "plApps": p["plApps"],
        })

    wrapper = {
        "generated": __import__("datetime").date.today().isoformat(),
        "source": "FBref (Sports Reference) — scraped per-season PL standard stats",
        "total_players": len(players),
        "players": players,
    }
    os.makedirs(os.path.dirname(SEASONS_OUT), exist_ok=True)
    with open(SEASONS_OUT, "w", encoding="utf-8") as f:
        json.dump(wrapper, f)
    print(f"wrote {len(players)} players → {os.path.normpath(SEASONS_OUT)}")
    return players


def merge_into_players(season_players):
    """Add seasons / firstSeason / lastSeason to existing players.json by name."""
    if not os.path.exists(PLAYERS):
        print("players.json not found — skipping merge")
        return
    by_name = {norm(p["name"]): p for p in season_players}
    with open(PLAYERS, encoding="utf-8") as f:
        raw = json.load(f)
    arr = raw["players"] if isinstance(raw, dict) else raw
    hit = 0
    for pl in arr:
        sp = by_name.get(norm(pl.get("name", "")))
        if sp:
            pl["seasons"] = sp["seasons"]
            pl["firstSeason"] = sp["firstSeason"]
            pl["lastSeason"] = sp["lastSeason"]
            hit += 1
    with open(PLAYERS, "w", encoding="utf-8") as f:
        json.dump(raw, f)
    print(f"merged seasons into players.json — matched {hit}/{len(arr)}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--merge", action="store_true", help="also fold seasons into players.json")
    args = ap.parse_args()
    sp = build()
    if args.merge:
        merge_into_players(sp)
