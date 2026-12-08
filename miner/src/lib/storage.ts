/** Typed localStorage for MINER: stats, the daily reset, the Nugget vault and unlocked cosmetics. */

import { localDateKey } from "./gameEngine";

const KEY = "miner.save.v1";

export interface Championship {
  code: string;
  at: string;
  daily: number;
  title: string;
}

export interface SaveData {
  version: 1;
  nuggets: number;
  lifetimeNuggets: number;
  allTimeBest: number;
  totalRuns: number;
  daily: { date: string; best: number; attempts: number };
  unlockedThemes: string[];
  activeTheme: string;
  unlockedTitles: string[];
  activeTitle: string;
  muted: boolean;
  /** The Hall of Fame: every 30/30 run ever. */
  championships: Championship[];
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    nuggets: 0,
    lifetimeNuggets: 0,
    allTimeBest: 0,
    totalRuns: 0,
    daily: { date: localDateKey(), best: 0, attempts: 0 },
    unlockedThemes: ["slate"],
    activeTheme: "slate",
    unlockedTitles: ["rookie"],
    activeTitle: "rookie",
    muted: false,
    championships: [],
  };
}

const num = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);
const strs = (v: unknown, d: string[]): string[] => (Array.isArray(v) && v.every((x) => typeof x === "string") ? v : d);

/** Roll the daily counters over when the local date changes. */
export function withDailyReset(s: SaveData, today: string = localDateKey()): SaveData {
  return s.daily.date === today ? s : { ...s, daily: { date: today, best: 0, attempts: 0 } };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  if (typeof window === "undefined") return base;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<SaveData>;
    const d = (p.daily ?? {}) as Partial<SaveData["daily"]>;
    const s: SaveData = {
      version: 1,
      nuggets: num(p.nuggets, 0),
      lifetimeNuggets: num(p.lifetimeNuggets, 0),
      allTimeBest: num(p.allTimeBest, 0),
      totalRuns: num(p.totalRuns, 0),
      daily: { date: typeof d.date === "string" ? d.date : base.daily.date, best: num(d.best, 0), attempts: num(d.attempts, 0) },
      unlockedThemes: Array.from(new Set(["slate", ...strs(p.unlockedThemes, [])])),
      activeTheme: typeof p.activeTheme === "string" ? p.activeTheme : "slate",
      unlockedTitles: Array.from(new Set(["rookie", ...strs(p.unlockedTitles, [])])),
      activeTitle: typeof p.activeTitle === "string" ? p.activeTitle : "rookie",
      muted: p.muted === true,
      championships: Array.isArray(p.championships) ? p.championships.filter((c): c is Championship => !!c && typeof c.code === "string") : [],
    };
    if (!s.unlockedThemes.includes(s.activeTheme)) s.activeTheme = "slate";
    if (!s.unlockedTitles.includes(s.activeTitle)) s.activeTitle = "rookie";
    return withDailyReset(s);
  } catch {
    return base;
  }
}

export function writeSave(s: SaveData): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked (private mode): the game keeps working for this session
  }
}
