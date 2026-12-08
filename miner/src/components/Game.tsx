"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Coins, Crown, Pickaxe, Store, Volume2, VolumeX } from "lucide-react";
import BoardGrid from "./BoardGrid";
import StageTracker from "./StageTracker";
import ShopModal from "./ShopModal";
import ResultModal, { type RunSummary } from "./ResultModal";
import Confetti from "./Confetti";
import {
  GAUNTLET_MINES,
  TOTAL_STAGES,
  dailyInfo,
  evaluatePick,
  generateBoard,
  mineIndices,
  rewardForStage,
  shareText,
  verificationCode,
  type Board,
  type DailyInfo,
} from "@/lib/gameEngine";
import { sound } from "@/lib/soundEngine";
import { defaultSave, loadSave, withDailyReset, writeSave, type SaveData } from "@/lib/storage";
import { THEMES, TITLES, themeById, titleById } from "@/lib/cosmetics";

type Mode = "daily" | "practice";
type Phase = "play" | "reveal" | "bust" | "won";

/** Physical numpad layout: 7-8-9 is the top row. Digit keys follow reading order (1 is top-left). */
const NUMPAD: Record<string, number> = { Numpad7: 0, Numpad8: 1, Numpad9: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad1: 6, Numpad2: 7, Numpad3: 8 };

const REVEAL_MS = 600;
const FLIP_MS = 420;

export default function Game() {
  const [save, setSave] = useState<SaveData>(defaultSave);
  const [loaded, setLoaded] = useState(false);
  const [daily, setDaily] = useState<DailyInfo>(() => dailyInfo());
  const [mode, setMode] = useState<Mode>("daily");
  const [practiceMines, setPracticeMines] = useState(1);
  const mines = mode === "daily" ? GAUNTLET_MINES : practiceMines;

  // a neutral placeholder for the server render; the real board is dealt in the browser on mount
  const [board, setBoard] = useState<Board>(() => ({ stage: 1, mines: GAUNTLET_MINES, tiles: Array(9).fill("gem") }));
  const [boardId, setBoardId] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [phase, setPhase] = useState<Phase>("play");
  const [picked, setPicked] = useState<number | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [shake, setShake] = useState(0);
  const [flash, setFlash] = useState(0);
  const [nugPop, setNugPop] = useState<{ n: number; id: number } | null>(null);

  // values timers and key handlers read without re-subscribing
  const run = useRef({ counted: false, nuggets: 0, boards: [] as number[][], picks: [] as number[] });
  const saveRef = useRef(save);
  // which records this run has broken (set as they happen, shown at the end)
  const bestMarks = useRef({ today: false, allTime: false });
  saveRef.current = save;

  // load the save on the client only (no hydration mismatch)
  useEffect(() => {
    const s = loadSave();
    setSave(s);
    sound.setMuted(s.muted);
    setDaily(dailyInfo());
    setBoard(generateBoard(1, GAUNTLET_MINES));
    setBoardId((b) => b + 1);
    setLoaded(true);
  }, []);

  const commit = useCallback((next: SaveData) => {
    setSave(next);
    writeSave(next);
  }, []);

  const newRun = useCallback(
    (m: number = mines) => {
      run.current = { counted: false, nuggets: 0, boards: [], picks: [] };
      setBoard(generateBoard(1, m));
      setBoardId((b) => b + 1);
      setCleared(0);
      setPicked(null);
      setPhase("play");
      setSummary(null);
      // a new day may have started while the tab was open
      const d = dailyInfo();
      setDaily(d);
      const s = withDailyReset(saveRef.current, d.date);
      if (s !== saveRef.current) commit(s);
    },
    [mines, commit],
  );

  const finish = useCallback(
    (kind: "bust" | "win", clearedNow: number) => {
      const s0 = saveRef.current;
      const practice = mode === "practice";
      const sum: RunSummary = {
        kind,
        practice,
        mines: board.mines,
        cleared: clearedNow,
        nuggets: run.current.nuggets,
        todayBest: s0.daily.best,
        allTimeBest: s0.allTimeBest,
        newTodayBest: !practice && bestMarks.current.today,
        newAllTimeBest: !practice && bestMarks.current.allTime,
      };
      if (kind === "win" && !practice) {
        const at = new Date().toISOString();
        void verificationCode({ daily: daily.number, boards: run.current.boards, picks: run.current.picks, finishedAt: at }).then((code) => {
          const s = saveRef.current;
          commit({ ...s, championships: [...s.championships, { code, at, daily: daily.number, title: titleById(s.activeTitle).name }] });
          setSummary({ ...sum, code, at });
        });
      } else setSummary(sum);
    },
    [mode, board.mines, daily.number, commit],
  );

  const pick = useCallback(
    (i: number) => {
      if (phase !== "play" || picked !== null || shopOpen || summary) return;
      sound.unlock();
      sound.flip();
      const res = evaluatePick(board, i);
      const stage = board.stage;
      const practice = mode === "practice";
      run.current.boards.push(mineIndices(board));
      run.current.picks.push(i);
      setPicked(i);

      let s = withDailyReset(saveRef.current, dailyInfo().date);
      if (!run.current.counted) {
        run.current.counted = true;
        bestMarks.current = { today: false, allTime: false };
        if (!practice) s = { ...s, totalRuns: s.totalRuns + 1, daily: { ...s.daily, attempts: s.daily.attempts + 1 } };
      }

      if (res.safe) {
        setPhase("reveal");
        setCleared(stage);
        window.setTimeout(() => sound.gem(stage), 90);
        if (!practice) {
          const gain = rewardForStage(stage);
          run.current.nuggets += gain;
          const today = Math.max(s.daily.best, stage), all = Math.max(s.allTimeBest, stage);
          if (stage > s.daily.best) bestMarks.current.today = true;
          if (stage > s.allTimeBest) bestMarks.current.allTime = true;
          s = { ...s, nuggets: s.nuggets + gain, lifetimeNuggets: s.lifetimeNuggets + gain, daily: { ...s.daily, best: today }, allTimeBest: all };
          setNugPop({ n: gain, id: Date.now() });
          window.setTimeout(() => sound.coin(), 260);
        }
        commit(s);
        window.setTimeout(() => {
          if (stage >= TOTAL_STAGES) {
            setPhase("won");
            sound.fanfare();
            finish("win", stage);
            return;
          }
          setBoard(generateBoard(stage + 1, board.mines));
          setBoardId((b) => b + 1);
          setPicked(null);
          setPhase("play");
        }, FLIP_MS + REVEAL_MS);
      } else {
        commit(s);
        setPhase("bust");
        window.setTimeout(() => {
          sound.explosion();
          setShake((k) => k + 1);
          setFlash((k) => k + 1);
        }, 180);
        window.setTimeout(() => finish("bust", stage - 1), 1150);
      }
    },
    [phase, picked, shopOpen, summary, board, mode, commit, finish],
  );

  // keyboard: 1-9 / numpad to pick, Space/Enter handled by the result screen, M to mute
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code in NUMPAD) {
        e.preventDefault();
        pick(NUMPAD[e.code]);
        return;
      }
      if (/^Digit[1-9]$/.test(e.code)) {
        e.preventDefault();
        pick(Number(e.code.slice(5)) - 1);
        return;
      }
      if (e.key === "m" || e.key === "M") toggleMute();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // the heartbeat: from stage 15 on, faster the deeper you go
  useEffect(() => {
    if (phase !== "play" || board.stage < 15 || summary) return;
    const depth = (board.stage - 15) / 15;
    const period = 1150 - depth * 500;
    const id = window.setInterval(() => sound.heartbeat(depth), period);
    sound.heartbeat(depth);
    return () => window.clearInterval(id);
  }, [phase, board.stage, summary]);

  const toggleMute = () => {
    sound.unlock();
    const m = !saveRef.current.muted;
    sound.setMuted(m);
    commit({ ...saveRef.current, muted: m });
  };

  const switchMode = (m: Mode, pm: number = practiceMines) => {
    sound.unlock();
    sound.click();
    setMode(m);
    if (m === "practice") setPracticeMines(pm);
    newRun(m === "daily" ? GAUNTLET_MINES : pm);
  };

  const theme = themeById(save.activeTheme);
  const title = titleById(save.activeTitle);
  const accent = !loaded ? "#22D3EE" : mode === "daily" ? daily.accent : "#94A3B8";
  const shareCard = useMemo(
    () =>
      summary
        ? shareText({ daily, cleared: summary.cleared, busted: summary.kind === "bust", todayBest: summary.practice ? summary.cleared : summary.todayBest, title: title.name, verification: summary.code })
        : "",
    [summary, daily, title.name],
  );
  const stagePlaying = phase === "bust" ? cleared + 1 : Math.min(board.stage, TOTAL_STAGES);
  const deep = board.stage >= 15 && phase === "play";

  // shop actions
  const buy = (kind: "theme" | "title", id: string) => {
    const s = saveRef.current;
    const item = kind === "theme" ? THEMES.find((t) => t.id === id) : TITLES.find((t) => t.id === id);
    if (!item || s.nuggets < item.price) return;
    sound.unlock();
    sound.coin();
    commit(
      kind === "theme"
        ? { ...s, nuggets: s.nuggets - item.price, unlockedThemes: [...s.unlockedThemes, id], activeTheme: id }
        : { ...s, nuggets: s.nuggets - item.price, unlockedTitles: [...s.unlockedTitles, id], activeTitle: id },
    );
  };

  return (
    <main
      key={`shake-${shake}`}
      className={`relative mx-auto flex h-[100dvh] w-full max-w-[560px] flex-col overflow-hidden px-[max(12px,env(safe-area-inset-left))] pb-[max(10px,env(safe-area-inset-bottom))] pt-[max(10px,env(safe-area-inset-top))] ${shake ? "shake" : ""}`}
      style={{ ["--accent" as string]: accent }}
    >
      {/* header */}
      <header className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Pickaxe className="h-6 w-6 shrink-0 text-[var(--accent)]" />
          <div className="min-w-0 leading-tight">
            <h1 className="text-xl font-black tracking-[0.22em] text-white">MINER</h1>
            <p className="truncate text-[11px] font-semibold text-slate-400">
              {loaded ? (
                <>
                  #{daily.number} — <span className="text-[var(--accent)]">{daily.title}</span>
                </>
              ) : (
                "Loading the shaft…"
              )}
            </p>
          </div>
        </div>
        {save.championships.length > 0 && (
          <span className="hidden items-center gap-1 rounded-full bg-amber-400/10 px-2 py-1 text-xs font-bold text-amber-300 sm:inline-flex" title="Hall of Fame">
            <Crown className="h-3.5 w-3.5" />×{save.championships.length}
          </span>
        )}
        <div className="relative flex items-center gap-1 rounded-full bg-[#131A2A] px-3 py-1.5 text-sm font-black tabular-nums text-amber-400 ring-1 ring-amber-500/20">
          <Coins className="h-4 w-4" />
          {loaded ? save.nuggets.toLocaleString() : "…"}
          {nugPop && (
            <span key={nugPop.id} className="nug-pop pointer-events-none absolute -bottom-5 right-2 text-xs font-black text-amber-300">
              +{nugPop.n}
            </span>
          )}
        </div>
        <button onClick={() => { sound.unlock(); sound.click(); setShopOpen(true); }} className="rounded-full bg-[#131A2A] p-2 text-slate-300 ring-1 ring-white/5 hover:text-white" aria-label="Open the Vault shop">
          <Store className="h-5 w-5" />
        </button>
        <button onClick={toggleMute} className="rounded-full bg-[#131A2A] p-2 text-slate-300 ring-1 ring-white/5 hover:text-white" aria-label={save.muted ? "Unmute" : "Mute"}>
          {save.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </header>

      {/* modes */}
      <div className="mt-3 flex rounded-2xl bg-[#131A2A] p-1 ring-1 ring-white/5">
        <button
          onClick={() => mode !== "daily" && switchMode("daily")}
          className={`flex-1 rounded-xl py-2 text-xs font-black uppercase tracking-wider transition ${mode === "daily" ? "bg-[var(--accent)] text-black" : "text-slate-400 hover:text-white"}`}
        >
          Daily Gauntlet
        </button>
        <button
          onClick={() => mode !== "practice" && switchMode("practice")}
          className={`flex-1 rounded-xl py-2 text-xs font-black uppercase tracking-wider transition ${mode === "practice" ? "bg-slate-300 text-black" : "text-slate-400 hover:text-white"}`}
        >
          Practice
        </button>
      </div>

      {/* the day's numbers, or the practice settings */}
      <div className="mt-2 flex min-h-[44px] items-center justify-between gap-2 text-center">
        {mode === "daily" ? (
          <>
            <MiniStat label="Today's best" value={loaded ? `${save.daily.best}/${TOTAL_STAGES}` : "–"} />
            <MiniStat label="Attempts today" value={loaded ? String(save.daily.attempts) : "–"} />
            <MiniStat label="All-time best" value={loaded ? `${save.allTimeBest}/${TOTAL_STAGES}` : "–"} />
          </>
        ) : (
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-left text-[11px] leading-tight text-slate-400">
              Warm up with fewer mines.
              <br />
              No Nuggets, no stats.
            </span>
            <div className="flex gap-1">
              {[1, 2].map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode("practice", m)}
                  className={`rounded-xl px-3 py-2 text-xs font-black transition ${practiceMines === m ? "bg-slate-200 text-black" : "bg-[#131A2A] text-slate-300 ring-1 ring-white/5 hover:text-white"}`}
                >
                  {m} mine{m > 1 ? "s" : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3">
        <StageTracker cleared={cleared} stage={stagePlaying} mines={mines} busted={phase === "bust"} />
      </div>

      {/* the board */}
      <div className="flex min-h-0 flex-1 items-center justify-center py-3">
        <div className={`relative aspect-square w-[min(100%,calc(100dvh-330px))] max-w-[460px] ${deep ? "deep-pulse" : ""}`}>
          <BoardGrid tiles={board.tiles} picked={picked} revealAll={picked !== null} disabled={!loaded || phase !== "play" || !!summary || shopOpen} theme={theme} boardKey={String(boardId)} onPick={pick} />
          {phase === "reveal" && picked !== null && <div key={`ok-${boardId}`} className="safe-burst pointer-events-none absolute inset-0 rounded-3xl" />}
        </div>
      </div>

      <footer className="text-center text-[11px] text-slate-500">
        {phase === "play" ? (
          <>
            Pick 1 of 9 · <span className="text-emerald-400">{9 - mines} gems</span>, <span className="text-red-400">{mines} mine{mines > 1 ? "s" : ""}</span>
            <span className="hidden sm:inline"> · keys 1–9 or numpad</span>
          </>
        ) : phase === "reveal" ? (
          <span className="font-bold text-emerald-400">Safe! {cleared}/{TOTAL_STAGES}</span>
        ) : phase === "bust" ? (
          <span className="font-bold text-red-400">BOOM.</span>
        ) : (
          <span className="font-bold text-amber-300">30/30!</span>
        )}
        {mode === "daily" && <span className="ml-1 text-slate-600">· “{title.name}”</span>}
      </footer>

      {/* the explosion's crimson flash */}
      {flash > 0 && <div key={`flash-${flash}`} className="crimson-flash pointer-events-none fixed inset-0 z-30" aria-hidden="true" />}

      {phase === "won" && <Confetti />}
      {summary && <ResultModal run={summary} daily={daily} shareCard={shareCard} onPlayAgain={() => { sound.unlock(); sound.click(); newRun(); }} />}
      {shopOpen && (
        <ShopModal
          save={save}
          onClose={() => setShopOpen(false)}
          onBuyTheme={(id) => buy("theme", id)}
          onEquipTheme={(id) => { sound.click(); commit({ ...saveRef.current, activeTheme: id }); }}
          onBuyTitle={(id) => buy("title", id)}
          onEquipTitle={(id) => { sound.click(); commit({ ...saveRef.current, activeTitle: id }); }}
        />
      )}
    </main>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 rounded-xl bg-[#131A2A] px-2 py-1.5 ring-1 ring-white/5">
      <div className="text-base font-black leading-tight tabular-nums text-white">{value}</div>
      <div className="text-[9px] font-semibold uppercase leading-tight tracking-wider text-slate-500">{label}</div>
    </div>
  );
}
