"""The sports database behind the app's Database section, rebuilt every night into docs/db/.

Every game we keep, league by league, plus players, tennis ratings and the all-time lists:

* docs/db/meta.json: what's in it (seasons per league, how far back each goes, when it was built)
* docs/db/<league>.json: every game (season, date, teams, score, postseason / overtime / neutral site, and the starting
  pitchers or quarterbacks where we have them) and the league's rostered players. The app works out standings, team
  histories, head-to-head records, records and streaks from these in the browser.
* docs/db/players.json: this season's stat leaders, MLB pitchers' seasons since 2020 and the top tennis players
* docs/db/greats.json: the all-time top 200 players and the greatest moments

Sources: data/history/*.csv (built nightly by team_history.py), nflverse's games file (downloaded by sports_engine.py),
docs/allstars.json and docs/rosters.json (alerts/allstars.mjs and alerts/rosters.mjs), snapshot.json (engine.py) and
alerts/legends.js and alerts/moments.js. A league whose source is missing keeps the file it had.

Run: python db_build.py [path to nflverse games.csv]
"""
import csv, datetime as dt, glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "docs", "db")
NAMES = {"nfl": "NFL", "nba": "NBA", "mlb": "MLB", "nhl": "NHL", "epl": "Premier League", "cfb": "College Football", "cbb": "College Basketball"}
SPLIT = {"nba", "nhl", "epl", "cbb"}                      # seasons that cross the new year: "2025-26"
REGULAR = {"nba": 82, "nhl": 82, "mlb": 162}               # games a team plays before the postseason
POST, OT, NEUTRAL = 1, 2, 4                                # game flags

# historical NFL names for the codes nflverse uses; relocated teams keep one franchise (its current name)
from sports_engine import NFL_NAMES
# football-data's short Premier League names ("Man City") to full ones: team_models.EPL_NAMES, read without importing it
import ast
EPL_NAMES = ast.literal_eval(re.search(r"^EPL_NAMES = (\{.*?\})\n", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "team_models.py"), encoding="utf-8").read(), re.S | re.M).group(1))
NFL_OLD = {"OAK": "Oakland Raiders", "SD": "San Diego Chargers", "STL": "St. Louis Rams"}
NFL_FRANCHISE = {"OAK": "LV", "SD": "LAC", "STL": "LA"}


def label(lg, y):
    return f"{y}-{str(y + 1)[2:]}" if lg in SPLIT else str(y)


def ymd(d):
    return int(str(d)[:10].replace("-", ""))


def num(x):
    try:
        v = float(x)
        return int(v) if v == int(v) else v
    except (TypeError, ValueError):
        return None


class League:
    def __init__(self, lg):
        self.lg, self.teams, self.tix, self.people, self.pix, self.games, self.seasons, self.franchise = lg, [], {}, [], {}, [], [], {}

    def team(self, name):
        if name not in self.tix: self.tix[name] = len(self.teams); self.teams.append(name)
        return self.tix[name]

    def person(self, name):
        if not name: return -1
        if name not in self.pix: self.pix[name] = len(self.people); self.people.append(name)
        return self.pix[name]

    def season(self, y):
        if y not in self.seasons: self.seasons.append(y)
        return self.seasons.index(y)

    def add(self, y, date, home, away, hs, as_, flags=0, hp=None, ap=None):
        if hs is None or as_ is None: return
        row = [self.season(y), ymd(date), self.team(home), self.team(away), hs, as_, flags]
        if hp is not None or ap is not None: row += [self.person(hp), self.person(ap)]
        self.games.append(row)

    def mark_postseason(self):
        """NBA, NHL and MLB files don't mark the postseason: a team's games past its regular-season count are."""
        n = REGULAR.get(self.lg)
        if not n: return
        self.games.sort(key=lambda g: (g[0], g[1]))
        seen = {}
        for g in self.games:
            k = g[0]
            a, b = seen.get((k, g[2]), 0), seen.get((k, g[3]), 0)
            if a >= n and b >= n: g[6] |= POST
            seen[(k, g[2])], seen[(k, g[3])] = a + 1, b + 1

    def dump(self, extra=None):
        order = sorted(range(len(self.seasons)), key=lambda i: self.seasons[i])
        remap = {old: new for new, old in enumerate(order)}
        for g in self.games: g[0] = remap[g[0]]
        self.seasons = [self.seasons[i] for i in order]
        self.games.sort(key=lambda g: (g[0], g[1]))
        out = {"lg": self.lg, "name": NAMES[self.lg], "teams": self.teams, "seasons": [label(self.lg, y) for y in self.seasons],
               "years": self.seasons, "people": self.people, "g": self.games}
        if self.franchise: out["franchise"] = self.franchise
        out.update(extra or {})
        return out


def load_history(lg):
    L = League(lg)
    for path in sorted(glob.glob(os.path.join(HERE, "data", "history", f"{lg}_*.csv"))):
        m = re.search(rf"{lg}_(\d{{4}})\.csv$", path)
        if not m: continue
        y = int(m.group(1))
        for r in csv.DictReader(open(path, encoding="utf-8")):
            if lg == "epl":
                L.add(y, r["date"], EPL_NAMES.get(r["home"], r["home"]), EPL_NAMES.get(r["away"], r["away"]), num(r["hg"]), num(r["ag"]))
                continue
            f = 0
            if r.get("type") == "3": f |= POST
            if r.get("neutral") == "1": f |= NEUTRAL
            if r.get("ot") not in (None, "", "0"): f |= OT
            if lg == "mlb": L.add(y, r["date"], r["home"], r["away"], num(r["hs"]), num(r["as"]), f, r.get("hsp_name") or None, r.get("asp_name") or None)
            else: L.add(y, r["date"], r["home"], r["away"], num(r["hs"]), num(r["as"]), f)
    L.mark_postseason()
    return L


def load_nfl(path):
    L = League("nfl")
    for r in csv.DictReader(open(path, encoding="utf-8")):
        if r["game_type"] not in ("REG", "WC", "DIV", "CON", "SB") or r["home_score"] in ("", "NA"): continue
        name = lambda c: NFL_OLD.get(c) or NFL_NAMES.get(NFL_FRANCHISE.get(c, c), c)
        h, a = name(r["home_team"]), name(r["away_team"])
        for c, n in ((r["home_team"], h), (r["away_team"], a)):
            cur = NFL_NAMES.get(NFL_FRANCHISE.get(c, c))
            if cur and cur != n: L.franchise[n] = cur
        f = (POST if r["game_type"] != "REG" else 0) | (OT if r.get("overtime") == "1" else 0) | (NEUTRAL if r.get("location") == "Neutral" else 0)
        L.add(int(r["season"]), r["gameday"], h, a, num(r["home_score"]), num(r["away_score"]), f,
              r.get("home_qb_name") if r.get("home_qb_name") not in ("", "NA") else None, r.get("away_qb_name") if r.get("away_qb_name") not in ("", "NA") else None)
    return L


def rosters():
    try: R = json.load(open(os.path.join(HERE, "docs", "rosters.json")))
    except Exception: return {}
    return {lg: [[p.get("name"), p.get("team"), p.get("pos") or "", p.get("num") or "", 1 if p.get("rc") else 0] for p in L] for lg, L in (R.get("leagues") or {}).items()}


def players():
    out = {"leaders": {}, "mlb_pitchers": [], "tennis": {}}
    try:
        A = json.load(open(os.path.join(HERE, "docs", "allstars.json")))
        for lg, pools in (A.get("sports") or {}).items():
            groups = {k: [{"n": p.get("name"), "t": p.get("team"), "p": p.get("pos"), "line": p.get("line"), "s": p.get("s") or {}} for p in v]
                      for k, v in pools.items() if isinstance(v, list) and v and isinstance(v[0], dict) and "name" in v[0]}
            out["leaders"][lg] = {"season": pools.get("season"), "groups": groups}
    except Exception as e: print("db: no player stats:", e)
    for path in sorted(glob.glob(os.path.join(HERE, "data", "history", "mlb_pitchers_*.csv"))):
        for r in csv.DictReader(open(path, encoding="utf-8")):
            out["mlb_pitchers"].append([r["name"], int(r["season"]), num(r["ip"]), num(r["so"]), num(r["bb"]), num(r["hr"]), num(r["er"]), num(r["gs"])])
    try:
        S = json.load(open(os.path.join(HERE, "snapshot.json")))
        for t in ("atp", "wta"):
            T = S[t]; rows = []
            for p in sorted(T["players"], key=lambda p: -p["elo"])[:300]:
                h = p.get("hist") or []
                peak = max(h, key=lambda x: x[1]) if h else None
                rows.append({"n": p["name"], "c": p.get("ioc"), "h": p.get("hand"), "ht": p.get("ht"), "age": round(p["age"], 1) if p.get("age") else None,
                             "elo": round(p["elo"]), "s": {k: round(v) for k, v in (p.get("selo") or {}).items()}, "rk": p.get("rank"), "m": p.get("n"),
                             "sv": p.get("sv"), "rt": p.get("rt"), "pk": [peak[0], round(peak[1])] if peak else None, "form": p.get("form")})
            out["tennis"][t] = {"through": T.get("data_through"), "players": rows}
    except Exception as e: print("db: no tennis:", e)
    return out


def greats():
    def src(name):
        txt = open(os.path.join(HERE, "alerts", name), encoding="utf-8").read()
        return re.search(r"_SRC = `([^`]*)`", txt).group(1).strip().split("\n")
    legends = [[i + 1, *l.split("|")[:4]] for i, l in enumerate(src("legends.js"))]
    moments = [[i + 1, *l.split("|")[:4]] for i, l in enumerate(src("moments.js"))]
    return {"legends": legends, "moments": moments}


def write(name, obj):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f: json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)


def main(nfl_csv=None):
    R = rosters(); meta = {"built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "leagues": {}}
    old = {}
    try: old = json.load(open(os.path.join(OUT, "meta.json"))).get("leagues", {})
    except Exception: pass
    for lg in NAMES:
        if lg == "nfl":
            path = nfl_csv or os.path.join(HERE, "data", "sports", "nfl.csv")
            L = load_nfl(path) if path and os.path.exists(path) else None
        else:
            L = load_history(lg)
        if not L or not L.games:
            if lg in old: meta["leagues"][lg] = old[lg]; print(f"db: {lg}: no source, kept the last build")
            continue
        d = L.dump({"roster": R.get(lg, [])})
        write(f"{lg}.json", d)
        meta["leagues"][lg] = {"name": NAMES[lg], "seasons": d["seasons"], "since": d["seasons"][0], "teams": len(d["teams"]), "games": len(d["g"]), "players": len(d["roster"])}
        print(f"db: {lg}: {len(d['g']):,} games, {len(d['teams'])} teams, {d['seasons'][0]} to {d['seasons'][-1]}, {len(d['roster'])} players")
    write("players.json", players())
    write("greats.json", greats())
    write("meta.json", meta)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
