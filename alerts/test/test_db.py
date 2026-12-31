"""The Database builder (db_build.py). Run: python alerts/test/test_db.py"""
import csv, json, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
import db_build as D

fails = 0
def check(name, ok, got=None):
    global fails
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"  (got {got!r})"))
    if not ok: fails += 1

# DB1 seasons that cross the new year get a two-year label
check("DB1 NBA, NHL, EPL and college basketball seasons read 2025-26", D.label("nba", 2025) == "2025-26" and D.label("cbb", 2019) == "2019-20" and D.label("mlb", 2025) == "2025")

# DB2 the NBA's postseason: a team's games past 82 are postseason only when both teams have played 82
L = D.League("nba")
for i in range(82): L.add(2025, f"2025-11-{1 + i % 28:02d}", "A", "B", 100, 90)        # A and B play 82 regular games
L.add(2025, "2026-04-20", "A", "B", 110, 100)                                        # then a playoff game
L.add(2025, "2026-04-20", "A", "C", 110, 100)                                        # C hasn't played 82: regular season
L.mark_postseason()
post = [g for g in L.games if g[6] & D.POST]
check("DB2 postseason games are marked once both teams are past 82", len(post) == 1 and L.teams[post[0][3]] == "B", post)

# DB3 NFL: postseason, overtime, neutral sites, relocated franchises, quarterbacks
tmp = tempfile.mkdtemp(); p = os.path.join(tmp, "nfl.csv")
with open(p, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["season", "game_type", "gameday", "home_team", "away_team", "home_score", "away_score", "overtime", "location", "home_qb_name", "away_qb_name"])
    w.writerow([2002, "REG", "2002-09-08", "OAK", "SEA", 31, 17, 0, "Home", "Rich Gannon", "Trent Dilfer"])
    w.writerow([2023, "SB", "2024-02-11", "KC", "SF", 25, 22, 1, "Neutral", "Patrick Mahomes", "Brock Purdy"])
    w.writerow([2026, "REG", "2026-12-31", "KC", "LV", "NA", "NA", 0, "Home", "NA", "NA"])        # not played yet
N = D.load_nfl(p); d = N.dump()
sb = [g for g in d["g"] if d["teams"][g[2]] == "Kansas City Chiefs"][0]
check("DB3 unplayed games are left out", len(d["g"]) == 2, d["g"])
check("DB3 the Super Bowl is postseason, in overtime, at a neutral site", sb[6] == D.POST | D.OT | D.NEUTRAL, sb)
check("DB3 a relocated team keeps its old name and its franchise", "Oakland Raiders" in d["teams"] and d["franchise"].get("Oakland Raiders") == "Las Vegas Raiders", d.get("franchise"))
check("DB3 starting quarterbacks are kept", d["people"][sb[7]] == "Patrick Mahomes" and d["people"][sb[8]] == "Brock Purdy", d["people"])
check("DB3 seasons come out in order", d["seasons"] == ["2002", "2023"], d["seasons"])

# DB4 the Premier League's short names become full ones
check("DB4 Premier League names are full names", D.EPL_NAMES.get("Man City") == "Manchester City" and D.EPL_NAMES.get("Nott'm Forest") == "Nottingham Forest")

# DB5 the real build: every league file reads back, games are in date order and teams resolve
meta = json.load(open(os.path.join(D.OUT, "meta.json")))
for lg in meta["leagues"]:
    x = json.load(open(os.path.join(D.OUT, f"{lg}.json")))
    ok = all(0 <= g[2] < len(x["teams"]) and 0 <= g[3] < len(x["teams"]) and 0 <= g[0] < len(x["seasons"]) for g in x["g"]) and all((a[0], a[1]) <= (b[0], b[1]) for a, b in zip(x["g"], x["g"][1:]))
    check(f"DB5 {lg}: {len(x['g']):,} games read back in order", ok and len(x["g"]) == meta["leagues"][lg]["games"])
g = json.load(open(os.path.join(D.OUT, "greats.json")))
check("DB5 the all-time 200 and the greatest moments are there", len(g["legends"]) == 200 and len(g["moments"]) >= 30 and g["legends"][0][1] == "Michael Jordan", (len(g["legends"]), len(g["moments"])))

# DB6 history: champions every league, checked against seasons everyone knows
C = json.load(open(os.path.join(D.OUT, "champions.json")))
champ = lambda lg, season: next((r[1] for r in C.get(lg, []) if r[0] == season), None)
known = [("nfl", "2023", "Kansas City Chiefs"), ("nfl", "1985", "Chicago Bears"), ("nba", "2015-16", "Cleveland Cavaliers"), ("nba", "1997-98", "Bulls"),
         ("nba", "2022-23", "Denver Nuggets"), ("mlb", "2016", "Chicago Cubs"), ("mlb", "1927", "New York Yankees"), ("nhl", "2018-19", "St. Louis Blues"),
         ("epl", "1888-89", "Preston North End"), ("epl", "2015-16", "Leicester City"), ("cbb", "2023-24", "UConn Huskies"), ("cfb", "2022", "Georgia Bulldogs")]
for lg, season, want in known: check(f"DB6 {lg} {season}: {want}", champ(lg, season) == want, champ(lg, season))
nfl_titles = {}
for r in C["nfl"]: nfl_titles[r[1]] = nfl_titles.get(r[1], 0) + 1
check("DB6 every Super Bowl since the 1966 season is there", len(C["nfl"]) >= 59 and nfl_titles.get("New England Patriots") == 6, (len(C["nfl"]), nfl_titles.get("New England Patriots")))
mlb_f = {}
for r in C["mlb"]: k = r[4] if len(r) > 4 else r[1]; mlb_f[k] = mlb_f.get(k, 0) + 1
check("DB6 World Series titles count by franchise (Yankees 27, Giants 8)", mlb_f.get("New York Yankees") == 27 and mlb_f.get("San Francisco Giants") == 8, mlb_f)
T = json.load(open(os.path.join(D.OUT, "h_tennis.json")))
slams = {}
for s_ in T["atp"]["slams"]: slams[s_[2]] = slams.get(s_[2], 0) + 1
check("DB6 Grand Slams: Djokovic 24, Nadal 22, Federer 20", (slams.get("Novak Djokovic"), slams.get("Rafael Nadal"), slams.get("Roger Federer")) == (24, 22, 20), slams)
M = json.load(open(os.path.join(D.OUT, "h_mlb.json")))
check("DB6 MLB career leaders: Bonds 762 HR, Rose 4,256 hits", M["leaders"]["career"]["HR"][0] == ["Barry Bonds", 762] and M["leaders"]["career"]["H"][0] == ["Pete Rose", 4256], M["leaders"]["career"]["HR"][0])

print(f"\n{fails} failed" if fails else "\nall passed"); sys.exit(1 if fails else 0)
