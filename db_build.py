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
REGULAR = {"nba": 82}                                      # NBA files include the playoffs: a team's games past 82 are postseason
POST, OT, NEUTRAL = 1, 2, 4                                # game flags
RENAMED = {"mlb": {"Cleveland Indians": "Cleveland Guardians", "Oakland Athletics": "Athletics"}, "nhl": {"Utah Hockey Club": "Utah Mammoth"}}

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
        """The NBA files don't mark the playoffs: a team's games past its regular-season count are (MLB and NHL files have none)."""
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
    for old, new in RENAMED.get(lg, {}).items():
        if old in L.tix: L.franchise[old] = new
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


# ---- history: data/db_history (tools/db_history.py) plus champions from our own game files
HIST = os.path.join(HERE, "data", "db_history")


def hist(name):
    try: return json.load(open(os.path.join(HIST, name), encoding="utf-8"))
    except Exception: return None


def derived_champions(d):
    """The last postseason game of each season we have decides it (NFL, NBA, college); a finished Premier League season's
    table does for the EPL. Returns {season start year: [champion, runner-up, score]}."""
    out, lg = {}, d["lg"]
    if lg == "epl":
        for si, y in enumerate(d["years"]):
            gs = [g for g in d["g"] if g[0] == si]
            if len(gs) < 380: continue
            T = {}
            for g in gs:
                for t, us, them in ((g[2], g[4], g[5]), (g[3], g[5], g[4])):
                    x = T.setdefault(t, [0, 0, 0]); x[0] += 3 if us > them else 1 if us == them else 0; x[1] += us; x[2] += them
            top = sorted(T.items(), key=lambda kv: (-kv[1][0], -(kv[1][1] - kv[1][2]), -kv[1][1]))
            out[y] = [d["teams"][top[0][0]], d["teams"][top[1][0]], f"{top[0][1][0]} pts"]
        return out
    # only leagues whose files hold the postseason, and only once the final has been played (it falls in these months)
    FINAL = {"nfl": (1, 2), "nba": (5, 6, 7), "cfb": (1,), "cbb": (4,)}
    if lg not in FINAL: return out
    last = {}
    for g in d["g"]:
        if g[6] & POST: last[g[0]] = g
    for si, g in last.items():
        if int(str(g[1])[4:6]) not in FINAL[lg]: continue
        w, l = (g[2], g[3]) if g[4] > g[5] else (g[3], g[2])
        res = f"{max(g[4], g[5])}-{min(g[4], g[5])}"
        if lg == "nba":                                       # a best-of-seven: the champion won four games against the runner-up
            series = [x for x in d["g"] if x[0] == si and x[6] & POST and {x[2], x[3]} == {w, l}]
            wins = sum(1 for x in series if (x[2] == w) == (x[4] > x[5])); lost = len(series) - wins
            if wins != 4: continue
            res = f"4-{lost}"
        out[d["years"][si]] = [d["canon"](d["teams"][w]), d["canon"](d["teams"][l]), res]
    return out


def champions(built):
    """Every league's champions, newest first: [season label, champion, runner-up, result]."""
    st = hist("champions_static.json") or {}
    C = {}
    def put(lg, y, champ, ru, res="", fr=""):
        C.setdefault(lg, {})[y] = [champ, ru, res] + ([fr] if fr and fr != champ else [])
    m = hist("mlb.json")
    for y, w, l, r, *fr in (m or {}).get("ws", []):
        if y >= 1903: put("mlb", y, w, l, r, fr[0] if fr else "")           # the modern World Series
    for y, w, l in st.get("mlb", []): put("mlb", y, w, l)
    n_ = hist("nba.json")
    for y, lg, a, af, b, bf in (n_ or {}).get("champions", []):
        if lg == "NBA": put("nba", y - 1, af, bf)
    for y, w, l in st.get("nba", []): put("nba", y - 1, w, l)
    f = hist("nfl.json")
    for y, w, l, r in (f or {}).get("superbowls", []): put("nfl", y, w, l, r)
    e = hist("england.json")
    for y, w, l in (e or {}).get("champions", []): put("epl", y, w, l)
    for y, w, l in st.get("nhl", []): put("nhl", y - 1, w, l)
    # college names written short ("Florida") take the full name our game files use ("Florida Gators")
    NOT = {"State", "Tech", "A&M", "Southern", "Central", "Christian", "St.", "International", "Atlantic", "Gulf", "Valley", "Baptist", "Wesleyan"}
    def full(lg, short):
        d = built.get(lg); tag = " (vacated)" if short.endswith(" (vacated)") else ""; base = short.replace(" (vacated)", "")
        base = {"Connecticut": "UConn"}.get(base, base)
        if not d: return short
        c = sorted((t for t in d["teams"] if t.startswith(base + " ") and t[len(base) + 1:].split()[0] not in NOT and not t[len(base) + 1:].startswith("(")), key=len)
        return (c[0] if c else base) + tag
    for y, w, l in st.get("cfb", []): put("cfb", y, full("cfb", w), full("cfb", l))
    for y, w, l in st.get("cbb", []): put("cbb", y - 1, full("cbb", w), full("cbb", l))
    for lg, d in built.items():
        for y, (w, l, r) in derived_champions(d).items():
            if lg == "epl" and y in C.get("epl", {}): continue
            put(lg, y, w, l, r)
    split = lambda lg, y: f"{y}-{str(y + 1)[2:]}" if lg in SPLIT else str(y)
    return {lg: [[split(lg, y), *v] for y, v in sorted(x.items(), reverse=True)] for lg, x in C.items()}


def write(name, obj):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f: json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)


def main(nfl_csv=None):
    R = rosters(); meta = {"built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "leagues": {}}
    old = {}
    try: old = json.load(open(os.path.join(OUT, "meta.json"))).get("leagues", {})
    except Exception: pass
    built = {}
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
        built[lg] = dict(d, canon=lambda n, F=d.get("franchise") or {}: F.get(n, n))
        meta["leagues"][lg] = {"name": NAMES[lg], "seasons": d["seasons"], "since": d["seasons"][0], "teams": len(d["teams"]), "games": len(d["g"]), "players": len(d["roster"])}
        print(f"db: {lg}: {len(d['g']):,} games, {len(d['teams'])} teams, {d['seasons'][0]} to {d['seasons'][-1]}, {len(d['roster'])} players")
    write("players.json", players())
    write("greats.json", greats())
    # history: champions for every league, and each league's long record (loaded when its History tab opens)
    meta["history"] = {}
    for name, files in {"mlb": ["mlb.json"], "mlb_players": ["mlb_players.json"], "nba": ["nba.json"], "nfl": ["nfl.json", "nfl_players.json"],
                        "nfl_draft": ["nfl_draft.json"], "epl": ["england.json"], "tennis": ["tennis.json"]}.items():
        parts = [hist(f) for f in files]
        if not all(parts): continue
        obj = parts[0] if len(parts) == 1 else {**parts[0], "players": parts[1]}
        write(f"h_{name}.json", obj)
        meta["history"][name] = obj.get("through") or True
    write("champions.json", champions(built))
    write("meta.json", meta)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
