#!/usr/bin/env python3
"""
fbref_pl_seasons.py — scrape per-player, per-season Premier League standard
stats from FBref into a single CSV (one row per player-season-club).

⚠️  READ BEFORE RUNNING
    • FBref's Terms of Use prohibit automated scraping, and its data is licensed
      from Opta/StatsBomb with commercial restrictions. Statistics (facts) aren't
      copyrightable, but using a scraped dump in a PAID product is a real ToS /
      licensing risk. For anything commercial, ask Sports Reference / StatsBomb
      for permission or a licence first.
    • This script is deliberately SLOW and polite (one request every few seconds,
      backoff on 429, a descriptive User-Agent). Do not lower the delay.
    • This will NOT run in the killer-football sandbox (network is locked to
      GitHub/npm). Run it on your own machine with: pip install requests beautifulsoup4

Output: data/pl_season_stats.csv  (resumable — skips seasons already present)

Usage:
    python scripts/fbref_pl_seasons.py                 # all seasons 1992-93 → current
    python scripts/fbref_pl_seasons.py --start 2000 --end 2010
"""
import argparse, csv, os, re, sys, time, random
from datetime import datetime

try:
    import requests
    from bs4 import BeautifulSoup, Comment
except ImportError:
    sys.exit("Install deps first:  pip install requests beautifulsoup4")

COMP_ID = 9  # Premier League on FBref
BASE = "https://fbref.com/en/comps/{comp}/{season}/stats/{season}-Premier-League-Stats"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "pl_season_stats.csv")
DELAY = 6.0          # seconds between requests — be a good citizen
UA = "killer-football-research/1.0 (personal project; contact: you@example.com)"

FIELDS = ["season", "fbref_id", "player", "nationality", "position", "squad",
          "mp", "starts", "minutes", "goals", "assists", "yellow", "red"]


def season_strings(start_year: int, end_year: int):
    # PL seasons run e.g. "1992-1993" .. "2024-2025"
    return [f"{y}-{y+1}" for y in range(start_year, end_year)]


def fetch(url: str) -> str:
    """GET with polite delay + exponential backoff on rate limiting."""
    for attempt in range(5):
        time.sleep(DELAY + random.uniform(0, 1.5))
        r = requests.get(url, headers={"User-Agent": UA}, timeout=30)
        if r.status_code == 200:
            return r.text
        if r.status_code == 429:
            wait = 60 * (attempt + 1)
            print(f"  rate-limited (429) — sleeping {wait}s", flush=True)
            time.sleep(wait)
            continue
        if r.status_code == 404:
            return ""  # season page doesn't exist
        print(f"  HTTP {r.status_code} for {url}", flush=True)
        time.sleep(20)
    return ""


def find_stats_table(html: str):
    """The standard-stats table is often inside an HTML comment to deter scrapers."""
    soup = BeautifulSoup(html, "html.parser")
    t = soup.find("table", id="stats_standard")
    if t:
        return t
    for c in soup.find_all(string=lambda x: isinstance(x, Comment)):
        if "stats_standard" in c:
            inner = BeautifulSoup(c, "html.parser")
            t = inner.find("table", id="stats_standard")
            if t:
                return t
    return None


def cell(row, stat):
    el = row.find(["td", "th"], attrs={"data-stat": stat})
    return el.get_text(strip=True) if el else ""


def parse_rows(table, season):
    out = []
    for row in table.select("tbody tr"):
        if "thead" in (row.get("class") or []):
            continue
        name_cell = row.find(["td", "th"], attrs={"data-stat": "player"})
        if not name_cell or not name_cell.get_text(strip=True):
            continue
        link = name_cell.find("a")
        m = re.search(r"/players/([0-9a-f]+)/", link["href"]) if link and link.has_attr("href") else None
        fbref_id = m.group(1) if m else ""
        squad = cell(row, "team") or cell(row, "squad")
        out.append({
            "season": season,
            "fbref_id": fbref_id,
            "player": name_cell.get_text(strip=True),
            "nationality": cell(row, "nationality").split()[-1] if cell(row, "nationality") else "",
            "position": cell(row, "position"),
            "squad": squad,
            "mp": cell(row, "games"),
            "starts": cell(row, "games_starts"),
            "minutes": cell(row, "minutes").replace(",", ""),
            "goals": cell(row, "goals"),
            "assists": cell(row, "assists"),
            "yellow": cell(row, "cards_yellow"),
            "red": cell(row, "cards_red"),
        })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", type=int, default=1992)
    ap.add_argument("--end", type=int, default=datetime.now().year)
    args = ap.parse_args()

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    done = set()
    if os.path.exists(OUT):
        with open(OUT, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                done.add(r["season"])

    new = not os.path.exists(OUT)
    with open(OUT, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if new:
            w.writeheader()
        for season in season_strings(args.start, args.end):
            if season in done:
                print(f"skip {season} (already scraped)")
                continue
            url = BASE.format(comp=COMP_ID, season=season)
            print(f"scraping {season} …", flush=True)
            html = fetch(url)
            if not html:
                print(f"  no data for {season}")
                continue
            table = find_stats_table(html)
            if not table:
                print(f"  could not find stats_standard table for {season}")
                continue
            rows = parse_rows(table, season)
            for r in rows:
                w.writerow(r)
            f.flush()
            print(f"  +{len(rows)} player-rows")
    print(f"\nDone → {os.path.normpath(OUT)}")


if __name__ == "__main__":
    main()
