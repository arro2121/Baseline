"""History for the Database: the long records our nightly game files don't reach, as compact JSON in data/db_history/.

Sources (all public, on GitHub):
* MLB 1871-2021: the Lahman baseball database (Chadwick Bureau's baseballdatabank, a mirror) for team seasons, the World
  Series, batting and pitching careers and seasons, awards, All-Star selections and the Hall of Fame
* NBA 1946-47 to 2014-15: FiveThirtyEight's every-game file (team seasons and champions, BAA, NBA and ABA)
* NFL 1920-2020: FiveThirtyEight's every-game file (franchise seasons, the Super Bowl since the 1966 season)
* NFL players 1999 on: nflverse's weekly player stats (seasons and careers); the NFL draft from nflverse's nfldata
* English football 1888-89 on: James Curley's engsoccerdata (every league result; tables, champions, positions)
* Tennis 1968 on: Jeff Sackmann's match files (the mirror engine.py uses), for Grand Slam winners and tour titles

A few champions no file holds (the Stanley Cup, NBA titles 2016-21, World Series 2022-25, college champions before our
game files start) are written out below by hand. db_build.py adds the rest from the nightly game files.

The sources are mostly finished history, so this runs now and then: python tools/db_history.py
With --tennis-current it only refreshes this year's and last year's tennis (the nightly job does that).
"""
import csv, collections, datetime as dt, io, json, os, sys, urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "data", "db_history")
LAHMAN = "https://raw.githubusercontent.com/cbwinslow/baseballdatabank/master"
SRC = {
    "nba": "https://raw.githubusercontent.com/fivethirtyeight/data/master/nba-elo/nbaallelo.csv",
    "nfl": "https://raw.githubusercontent.com/fivethirtyeight/nfl-elo-game/master/data/nfl_games.csv",
    "england": "https://raw.githubusercontent.com/jalapic/engsoccerdata/master/data-raw/england.csv",
    "draft": "https://raw.githubusercontent.com/nflverse/nfldata/master/data/draft_picks.csv",
    "nflstats": "https://github.com/nflverse/nflverse-data/releases/download/player_stats/player_stats.csv",
}
TENNIS = "https://raw.githubusercontent.com/Aneeshers/tennis-sackmann-archive/main"
CACHE = os.environ.get("DB_HISTORY_CACHE", "")


def rows(url):
    name = url.rsplit("/", 1)[-1]
    if CACHE and os.path.exists(os.path.join(CACHE, name)):
        txt = open(os.path.join(CACHE, name), encoding="utf-8", errors="replace").read()
    else:
        txt = urllib.request.urlopen(url, timeout=180).read().decode("utf-8", errors="replace")
    return list(csv.DictReader(io.StringIO(txt)))


def n(x, d=0):
    try: return int(float(x))
    except (TypeError, ValueError): return d


def write(name, obj):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f: json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)
    print(f"history: {name} {os.path.getsize(os.path.join(OUT, name)) / 1024:.0f} KB")


# ---------------------------------------------------------------- MLB (Lahman)
MLB_NOW = {"Cleveland Indians": "Cleveland Guardians", "Oakland Athletics": "Athletics", "Los Angeles Angels of Anaheim": "Los Angeles Angels",
           "Florida Marlins": "Miami Marlins", "Tampa Bay Devil Rays": "Tampa Bay Rays", "Anaheim Angels": "Los Angeles Angels"}
AWARDS = {"Most Valuable Player": "MVP", "Cy Young Award": "Cy Young", "Rookie of the Year": "Rookie of the Year", "World Series MVP": "World Series MVP",
          "Triple Crown": "Triple Crown", "Pitching Triple Crown": "Pitching Triple Crown"}


def mlb():
    T = rows(f"{LAHMAN}/core/Teams.csv")
    last = {}
    for t in T: last[t["franchID"]] = t["name"]
    fran = {k: MLB_NOW.get(v, v) for k, v in last.items()}
    tid = {(t["yearID"], t["teamID"]): t for t in T}
    seasons = [[n(t["yearID"]), t["lgID"], fran[t["franchID"]], t["name"], n(t["W"]), n(t["L"]), n(t["Rank"]), t["divID"] or "",
                (1 if t["DivWin"] == "Y" else 0) | (2 if t["WCWin"] == "Y" else 0) | (4 if t["LgWin"] == "Y" else 0) | (8 if t["WSWin"] == "Y" else 0),
                n(t["R"]), n(t["RA"]), n(t["attendance"])] for t in T]
    ws = []
    for s in rows(f"{LAHMAN}/core/SeriesPost.csv"):
        if s["round"] != "WS": continue
        w, l = tid.get((s["yearID"], s["teamIDwinner"])), tid.get((s["yearID"], s["teamIDloser"]))
        ws.append([n(s["yearID"]), w["name"] if w else s["teamIDwinner"], l["name"] if l else s["teamIDloser"], f'{s["wins"]}-{s["losses"]}' + (f'-{s["ties"]}' if n(s["ties"]) else ""),
                   fran.get(w["franchID"]) if w else ""])          # the winner's franchise today, for counting titles
    people = {p["playerID"]: p for p in rows(f"{LAHMAN}/core/People.csv")}
    name = lambda i: (lambda p: f'{p["nameFirst"]} {p["nameLast"]}'.strip() if p else i)(people.get(i))
    # batting and pitching, by season (stints added up) and career
    B, P = collections.defaultdict(lambda: collections.Counter()), collections.defaultdict(lambda: collections.Counter())
    teams = collections.defaultdict(list)
    for b in rows(f"{LAHMAN}/core/Batting.csv"):
        k = (b["playerID"], n(b["yearID"]))
        for c in ("G", "AB", "R", "H", "2B", "3B", "HR", "RBI", "SB", "BB", "SO", "HBP", "SF", "SH"): B[k][c] += n(b[c])
        t = tid.get((b["yearID"], b["teamID"])); nm = fran.get(t["franchID"]) if t else b["teamID"]
        if nm not in teams[b["playerID"]]: teams[b["playerID"]].append(nm)
    for p in rows(f"{LAHMAN}/core/Pitching.csv"):
        k = (p["playerID"], n(p["yearID"]))
        for c in ("W", "L", "G", "GS", "CG", "SHO", "SV", "IPouts", "H", "ER", "HR", "BB", "SO"): P[k][c] += n(p[c])
        t = tid.get((p["yearID"], p["teamID"])); nm = fran.get(t["franchID"]) if t else p["teamID"]
        if nm not in teams[p["playerID"]]: teams[p["playerID"]].append(nm)
    CB, CP = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    span = collections.defaultdict(lambda: [9999, 0])
    for (i, y), c in B.items(): CB[i].update(c); span[i][0] = min(span[i][0], y); span[i][1] = max(span[i][1], y)
    for (i, y), c in P.items(): CP[i].update(c); span[i][0] = min(span[i][0], y); span[i][1] = max(span[i][1], y)
    avg = lambda c: c["H"] / c["AB"] if c["AB"] else 0
    pa = lambda c: c["AB"] + c["BB"] + c["HBP"] + c["SF"] + c["SH"]
    era = lambda c: c["ER"] * 27 / c["IPouts"] if c["IPouts"] else 99
    ip = lambda c: round(c["IPouts"] / 3, 1)

    def top(src, key, k=50, ok=lambda c: True, low=False, fmt=lambda v: v):
        L = [(i, c) for i, c in src.items() if ok(c)]
        L.sort(key=lambda x: key(x[1]), reverse=not low)
        return [[name(i[0] if isinstance(i, tuple) else i), *( [i[1]] if isinstance(i, tuple) else []), fmt(key(c))] for i, c in L[:k]]
    r3 = lambda v: round(v, 3); r2 = lambda v: round(v, 2)
    leaders = {
        "career": {"HR": top(CB, lambda c: c["HR"]), "H": top(CB, lambda c: c["H"]), "RBI": top(CB, lambda c: c["RBI"]), "R": top(CB, lambda c: c["R"]),
                   "SB": top(CB, lambda c: c["SB"]), "BB": top(CB, lambda c: c["BB"]), "AVG": top(CB, avg, ok=lambda c: c["AB"] >= 3000, fmt=r3),
                   "W": top(CP, lambda c: c["W"]), "SO": top(CP, lambda c: c["SO"]), "SV": top(CP, lambda c: c["SV"]), "SHO": top(CP, lambda c: c["SHO"]),
                   "IP": top(CP, lambda c: c["IPouts"], fmt=lambda v: round(v / 3)), "ERA": top(CP, era, ok=lambda c: c["IPouts"] >= 4500, low=True, fmt=r2)},
        "season": {"HR": top(B, lambda c: c["HR"]), "H": top(B, lambda c: c["H"]), "RBI": top(B, lambda c: c["RBI"]), "SB": top(B, lambda c: c["SB"]),
                   "AVG": top(B, avg, ok=lambda c: pa(c) >= 502, fmt=r3), "W": top(P, lambda c: c["W"]), "SO": top(P, lambda c: c["SO"]),
                   "SV": top(P, lambda c: c["SV"]), "ERA": top(P, era, ok=lambda c: c["IPouts"] >= 486, low=True, fmt=r2)},
    }
    allstar = collections.Counter(a["playerID"] for a in rows(f"{LAHMAN}/core/AllstarFull.csv"))
    aw = collections.defaultdict(list); by_year = []
    for a in rows(f"{LAHMAN}/contrib/AwardsPlayers.csv"):
        k = AWARDS.get(a["awardID"])
        if not k: continue
        aw[a["playerID"]].append(f'{k} {a["yearID"]}')
        by_year.append([n(a["yearID"]), k, a["lgID"], name(a["playerID"])])
    hof = {}
    for h in rows(f"{LAHMAN}/contrib/HallOfFame.csv"):
        if h["inducted"] == "Y" and h["category"] == "Player": hof[h["playerID"]] = n(h["yearID"])
    players = []
    for i in set(CB) | set(CP):
        b, p = CB.get(i, collections.Counter()), CP.get(i, collections.Counter())
        if b["AB"] < 1500 and p["IPouts"] < 2400 and i not in hof and not aw.get(i): continue
        row = {"n": name(i), "y": span[i], "t": teams[i][:6]}
        if b["AB"] >= 200: row["b"] = [b["G"], b["AB"], b["R"], b["H"], b["HR"], b["RBI"], b["SB"], round(avg(b), 3)]
        if p["IPouts"] >= 150: row["p"] = [p["W"], p["L"], p["G"], ip(p), p["SO"], p["SV"], round(era(p), 2)]
        if allstar.get(i): row["as"] = allstar[i]
        if aw.get(i): row["aw"] = aw[i]
        if i in hof: row["hof"] = hof[i]
        players.append(row)
    players.sort(key=lambda r: r["n"])
    halloffame = sorted([[y, name(i), (teams[i] or [""])[0]] for i, y in hof.items()], key=lambda x: (-x[0], x[1]))
    write("mlb.json", {"through": max(s[0] for s in seasons), "teams": seasons, "ws": ws, "leaders": leaders, "awards": sorted(by_year, key=lambda x: (-x[0], x[1], x[2])), "hof": halloffame})
    write("mlb_players.json", {"through": max(s[0] for s in seasons), "players": players})


# ---------------------------------------------------------------- NBA (FiveThirtyEight)
def nba():
    R = [r for r in rows(SRC["nba"]) if r["_iscopy"] == "0"]
    rec = {}; last_po = {}
    for r in R:
        y, lg = n(r["year_id"]), r["lg_id"]
        for side, opp, us, them in ((r["team_id"], r["opp_id"], n(r["pts"]), n(r["opp_pts"])), (r["opp_id"], r["team_id"], n(r["opp_pts"]), n(r["pts"]))):
            fr = r["fran_id"] if side == r["team_id"] else r["opp_fran"]
            k = (y, lg, side); x = rec.setdefault(k, {"fr": fr, "w": 0, "l": 0, "pf": 0, "pa": 0, "pw": 0, "pl": 0})
            po = r["is_playoffs"] == "1"
            x["p" + ("w" if us > them else "l") if po else ("w" if us > them else "l")] += 1
            if not po: x["pf"] += us; x["pa"] += them
        if r["is_playoffs"] == "1": last_po[(y, lg)] = r
    champs = []
    for (y, lg), r in sorted(last_po.items()):
        a, b = (r["team_id"], r["opp_id"]) if n(r["pts"]) > n(r["opp_pts"]) else (r["opp_id"], r["team_id"])
        champs.append([y, lg, a, rec[(y, lg, a)]["fr"], b, rec[(y, lg, b)]["fr"]])
        rec[(y, lg, a)]["champ"] = 2; rec[(y, lg, b)]["champ"] = 1
    seasons = [[y, lg, t, x["fr"], x["w"], x["l"], round(x["pf"] / max(1, x["w"] + x["l"]), 1), round(x["pa"] / max(1, x["w"] + x["l"]), 1), x["pw"], x["pl"], x.get("champ", 0)]
               for (y, lg, t), x in sorted(rec.items())]
    write("nba.json", {"through": max(s[0] for s in seasons), "teams": seasons, "champions": champs})


# ---------------------------------------------------------------- NFL (FiveThirtyEight, nflverse)
NFL538 = {"WSH": "WAS", "LAR": "LA", "OAK": "LV"}


def nfl():
    from sports_engine import NFL_NAMES
    sys.path.insert(0, HERE)
    G = rows(SRC["nfl"]); rec = {}; last = {}
    for g in G:
        s = n(g["season"]); po = g["playoff"] == "1"
        for t, o, us, them in ((g["team1"], g["team2"], n(g["score1"]), n(g["score2"])), (g["team2"], g["team1"], n(g["score2"]), n(g["score1"]))):
            nm = NFL_NAMES.get(NFL538.get(t, t))
            if not nm: continue
            x = rec.setdefault((s, nm), {"w": 0, "l": 0, "t": 0, "pf": 0, "pa": 0, "pw": 0, "pl": 0})
            if po: x["pw" if us > them else "pl"] += 1
            else: x["w" if us > them else "l" if us < them else "t"] += 1; x["pf"] += us; x["pa"] += them
        if po: last[s] = g
    sb = []
    for s, g in sorted(last.items()):
        if s < 1966: continue
        a, b = (g["team1"], g["team2"]) if n(g["score1"]) > n(g["score2"]) else (g["team2"], g["team1"])
        sb.append([s, NFL_NAMES.get(NFL538.get(a, a), a), NFL_NAMES.get(NFL538.get(b, b), b), f'{max(n(g["score1"]), n(g["score2"]))}-{min(n(g["score1"]), n(g["score2"]))}'])
    seasons = [[s, nm, x["w"], x["l"], x["t"], x["pf"], x["pa"], x["pw"], x["pl"]] for (s, nm), x in sorted(rec.items())]
    write("nfl.json", {"through": max(s[0] for s in seasons), "teams": seasons, "superbowls": sb})
    # the draft
    D = rows(SRC["draft"])
    write("nfl_draft.json", {"picks": [[n(d["season"]), n(d["round"]), n(d["pick"]), d["team"], d["pfr_name"], d["position"] or d.get("category", "")] for d in D if d.get("pfr_name")]})
    # players: weekly stats added up, regular season
    S = collections.defaultdict(collections.Counter); meta = {}
    keys = ("passing_yards", "passing_tds", "interceptions", "completions", "attempts", "rushing_yards", "rushing_tds", "carries", "receptions", "receiving_yards", "receiving_tds")
    for r in rows(SRC["nflstats"]):
        if r["season_type"] != "REG": continue
        k = (r["player_id"], n(r["season"]))
        c = S[k]; c["g"] += 1
        for f in keys: c[f] += n(r.get(f))
        meta[r["player_id"]] = (r["player_display_name"] or r["player_name"], r["position"], r["recent_team"])
    C = collections.defaultdict(collections.Counter); span = {}
    for (i, y), c in S.items():
        C[i].update(c); a = span.get(i, [y, y]); span[i] = [min(a[0], y), max(a[1], y)]
    short = {"passing_yards": "pass_yds", "passing_tds": "pass_td", "interceptions": "int", "rushing_yards": "rush_yds", "rushing_tds": "rush_td", "receptions": "rec", "receiving_yards": "rec_yds", "receiving_tds": "rec_td"}

    def top(src, f, k=50, season=False):
        L = sorted(src.items(), key=lambda x: -x[1][f])[:k]
        return [[meta.get(i[0] if season else i, ("?",))[0], *([i[1]] if season else []), c[f]] for i, c in L if c[f] > 0]
    leaders = {"career": {short[f]: top(C, f) for f in short}, "season": {short[f]: top(S, f, season=True) for f in short}}
    players = []
    for i, c in C.items():
        tot = c["passing_yards"] + c["rushing_yards"] + c["receiving_yards"]
        if tot < 1000 and c["passing_tds"] + c["rushing_tds"] + c["receiving_tds"] < 10: continue
        nm, pos, team = meta[i]
        players.append([nm, pos, team, span[i][0], span[i][1], c["g"], c["completions"], c["attempts"], c["passing_yards"], c["passing_tds"], c["interceptions"],
                        c["carries"], c["rushing_yards"], c["rushing_tds"], c["receptions"], c["receiving_yards"], c["receiving_tds"]])
    players.sort(key=lambda p: p[0])
    write("nfl_players.json", {"through": max(y for _, y in S), "leaders": leaders, "players": players})


# ---------------------------------------------------------------- English football (engsoccerdata)
def england():
    R = rows(SRC["england"]); T = collections.defaultdict(lambda: collections.defaultdict(lambda: [0] * 6))
    for r in R:
        s, tier = n(r["Season"]), n(r["tier"])
        hg, vg = n(r["hgoal"]), n(r["vgoal"])
        for club, gf, ga in ((r["home"], hg, vg), (r["visitor"], vg, hg)):
            x = T[(s, tier)][club]; x[0] += gf > ga; x[1] += gf == ga; x[2] += gf < ga; x[3] += gf; x[4] += ga
    tables, champs, pos, alltime = {}, [], collections.defaultdict(list), collections.defaultdict(lambda: [0] * 7)
    for (s, tier), clubs in sorted(T.items()):
        ppw = 3 if s >= 1981 else 2
        rows_ = sorted(([c, *x[:5], x[0] * ppw + x[1]] for c, x in clubs.items()), key=lambda r: (-r[6], -(r[4] - r[5]), -r[4]))
        for i, r in enumerate(rows_): pos[r[0]].append([s, tier, i + 1])
        if tier == 1:
            tables[s] = [[r[0], r[1], r[2], r[3], r[4], r[5], r[6]] for r in rows_]
            champs.append([s, rows_[0][0], rows_[1][0]])
            for r in rows_:
                a = alltime[r[0]]; a[0] += 1; a[1] += r[1]; a[2] += r[2]; a[3] += r[3]; a[4] += r[4]; a[5] += r[5]; a[6] += r[1] * 3 + r[2]
    at = sorted(([c, *a] for c, a in alltime.items()), key=lambda r: -r[7])
    write("england.json", {"through": max(tables), "champions": champs, "tables": tables, "alltime": at, "positions": pos})


# ---------------------------------------------------------------- tennis (Sackmann)
SLAMS = {"Australian Open": "Australian Open", "Roland Garros": "French Open", "French Open": "French Open", "Wimbledon": "Wimbledon", "US Open": "US Open", "Us Open": "US Open"}


def tennis_year(tour, y):
    try: R = rows(f"{TENNIS}/{tour}/{tour}_matches_{y}.csv")
    except Exception as e: print(f"history: no {tour} {y} ({e})"); return None
    out = []
    for r in R:
        if r.get("round") != "F" or r.get("tourney_level") in ("D", "C", "S", "E", "J"): continue
        out.append([n(r["tourney_date"]), r["tourney_name"], r["tourney_level"], r["surface"], r["winner_name"], r["loser_name"], r.get("score", "")])
    return out


def tennis(years):
    path = os.path.join(OUT, "tennis_finals.json")
    F = json.load(open(path)) if os.path.exists(path) else {}
    for tour in ("atp", "wta"):
        F.setdefault(tour, {})
        for y in years:
            got = tennis_year(tour, y)
            if got is not None: F[tour][str(y)] = got
    write("tennis_finals.json", F)
    out = {}
    for tour, Y in F.items():
        slams, titles = [], collections.defaultdict(lambda: {"t": 0, "g": 0, "f": 0, "first": 9999, "last": 0})
        for y, finals in sorted(Y.items()):
            for d, name, lvl, surf, w, l, score in finals:
                t = titles[w]; t["t"] += 1; t["first"] = min(t["first"], int(y)); t["last"] = max(t["last"], int(y))
                titles[l]["f"] += 1
                if lvl == "G" and name in SLAMS:
                    t["g"] += 1; slams.append([int(y), SLAMS[name], w, l, score])
        top = sorted(([k, v["t"], v["g"], v["t"] + v["f"], v["first"], v["last"]] for k, v in titles.items() if v["t"]), key=lambda r: (-r[1], -r[2]))[:200]
        out[tour] = {"slams": sorted(slams, key=lambda s: (-s[0], ["Australian Open", "French Open", "Wimbledon", "US Open"].index(s[1]))), "titles": top}
    out["through"] = max(int(y) for Y in F.values() for y in Y)
    write("tennis.json", out)


# ---------------------------------------------------------------- champions no file holds
STATIC = {
    "nhl": [[2025, "Florida Panthers", "Edmonton Oilers"], [2024, "Florida Panthers", "Edmonton Oilers"], [2023, "Vegas Golden Knights", "Florida Panthers"],
            [2022, "Colorado Avalanche", "Tampa Bay Lightning"], [2021, "Tampa Bay Lightning", "Montreal Canadiens"], [2020, "Tampa Bay Lightning", "Dallas Stars"],
            [2019, "St. Louis Blues", "Boston Bruins"], [2018, "Washington Capitals", "Vegas Golden Knights"], [2017, "Pittsburgh Penguins", "Nashville Predators"],
            [2016, "Pittsburgh Penguins", "San Jose Sharks"], [2015, "Chicago Blackhawks", "Tampa Bay Lightning"], [2014, "Los Angeles Kings", "New York Rangers"],
            [2013, "Chicago Blackhawks", "Boston Bruins"], [2012, "Los Angeles Kings", "New Jersey Devils"], [2011, "Boston Bruins", "Vancouver Canucks"],
            [2010, "Chicago Blackhawks", "Philadelphia Flyers"], [2009, "Pittsburgh Penguins", "Detroit Red Wings"], [2008, "Detroit Red Wings", "Pittsburgh Penguins"],
            [2007, "Anaheim Ducks", "Ottawa Senators"], [2006, "Carolina Hurricanes", "Edmonton Oilers"], [2004, "Tampa Bay Lightning", "Calgary Flames"],
            [2003, "New Jersey Devils", "Mighty Ducks of Anaheim"], [2002, "Detroit Red Wings", "Carolina Hurricanes"], [2001, "Colorado Avalanche", "New Jersey Devils"],
            [2000, "New Jersey Devils", "Dallas Stars"], [1999, "Dallas Stars", "Buffalo Sabres"], [1998, "Detroit Red Wings", "Washington Capitals"],
            [1997, "Detroit Red Wings", "Philadelphia Flyers"], [1996, "Colorado Avalanche", "Florida Panthers"], [1995, "New Jersey Devils", "Detroit Red Wings"],
            [1994, "New York Rangers", "Vancouver Canucks"], [1993, "Montreal Canadiens", "Los Angeles Kings"], [1992, "Pittsburgh Penguins", "Chicago Blackhawks"],
            [1991, "Pittsburgh Penguins", "Minnesota North Stars"], [1990, "Edmonton Oilers", "Boston Bruins"], [1989, "Calgary Flames", "Montreal Canadiens"],
            [1988, "Edmonton Oilers", "Boston Bruins"], [1987, "Edmonton Oilers", "Philadelphia Flyers"], [1986, "Montreal Canadiens", "Calgary Flames"],
            [1985, "Edmonton Oilers", "Philadelphia Flyers"], [1984, "Edmonton Oilers", "New York Islanders"], [1983, "New York Islanders", "Edmonton Oilers"],
            [1982, "New York Islanders", "Vancouver Canucks"], [1981, "New York Islanders", "Minnesota North Stars"], [1980, "New York Islanders", "Philadelphia Flyers"],
            [1979, "Montreal Canadiens", "New York Rangers"], [1978, "Montreal Canadiens", "Boston Bruins"], [1977, "Montreal Canadiens", "Boston Bruins"],
            [1976, "Montreal Canadiens", "Philadelphia Flyers"], [1975, "Philadelphia Flyers", "Buffalo Sabres"], [1974, "Philadelphia Flyers", "Boston Bruins"],
            [1973, "Montreal Canadiens", "Chicago Black Hawks"], [1972, "Boston Bruins", "New York Rangers"], [1971, "Montreal Canadiens", "Chicago Black Hawks"],
            [1970, "Boston Bruins", "St. Louis Blues"], [1969, "Montreal Canadiens", "St. Louis Blues"], [1968, "Montreal Canadiens", "St. Louis Blues"]],
    "nba": [[2021, "Milwaukee Bucks", "Phoenix Suns"], [2020, "Los Angeles Lakers", "Miami Heat"], [2019, "Toronto Raptors", "Golden State Warriors"],
            [2018, "Golden State Warriors", "Cleveland Cavaliers"], [2017, "Golden State Warriors", "Cleveland Cavaliers"], [2016, "Cleveland Cavaliers", "Golden State Warriors"]],
    "mlb": [[2025, "Los Angeles Dodgers", "Toronto Blue Jays"], [2024, "Los Angeles Dodgers", "New York Yankees"], [2023, "Texas Rangers", "Arizona Diamondbacks"],
            [2022, "Houston Astros", "Philadelphia Phillies"]],
    "cfb": [[2017, "Alabama", "Georgia"], [2016, "Clemson", "Alabama"], [2015, "Alabama", "Clemson"], [2014, "Ohio State", "Oregon"], [2013, "Florida State", "Auburn"],
            [2012, "Alabama", "Notre Dame"], [2011, "Alabama", "LSU"], [2010, "Auburn", "Oregon"], [2009, "Alabama", "Texas"], [2008, "Florida", "Oklahoma"],
            [2007, "LSU", "Ohio State"], [2006, "Florida", "Ohio State"], [2005, "Texas", "USC"], [2004, "USC (vacated)", "Oklahoma"], [2003, "LSU", "Oklahoma"],
            [2002, "Ohio State", "Miami"], [2001, "Miami", "Nebraska"], [2000, "Oklahoma", "Florida State"], [1999, "Florida State", "Virginia Tech"], [1998, "Tennessee", "Florida State"]],
    "cbb": [[2019, "Virginia", "Texas Tech"], [2018, "Villanova", "Michigan"], [2017, "North Carolina", "Gonzaga"], [2016, "Villanova", "North Carolina"],
            [2015, "Duke", "Wisconsin"], [2014, "Connecticut", "Kentucky"], [2013, "Louisville (vacated)", "Michigan"], [2012, "Kentucky", "Kansas"],
            [2011, "Connecticut", "Butler"], [2010, "Duke", "Butler"], [2009, "North Carolina", "Michigan State"], [2008, "Kansas", "Memphis"],
            [2007, "Florida", "Ohio State"], [2006, "Florida", "UCLA"], [2005, "North Carolina", "Illinois"], [2004, "Connecticut", "Georgia Tech"],
            [2003, "Syracuse", "Kansas"], [2002, "Maryland", "Indiana"], [2001, "Duke", "Arizona"], [2000, "Michigan State", "Florida"],
            [1999, "Connecticut", "Duke"], [1998, "Kentucky", "Utah"], [1997, "Arizona", "Kentucky"], [1996, "Kentucky", "Syracuse"], [1995, "UCLA", "Arkansas"],
            [1994, "Arkansas", "Duke"], [1993, "North Carolina", "Michigan"], [1992, "Duke", "Michigan"], [1991, "Duke", "Kansas"], [1990, "UNLV", "Duke"],
            [1989, "Michigan", "Seton Hall"], [1988, "Kansas", "Oklahoma"], [1987, "Indiana", "Syracuse"], [1986, "Louisville", "Duke"], [1985, "Villanova", "Georgetown"]],
}


if __name__ == "__main__":
    sys.path.insert(0, HERE)
    year = dt.date.today().year
    if "--tennis-current" in sys.argv:
        tennis([year - 1, year])
    else:
        for f in (mlb, nba, nfl, england):
            try: f()
            except Exception as e: print(f"history: {f.__name__} failed ({e}); kept the last copy")
        tennis(range(1968, year + 1))
        write("champions_static.json", STATIC)
