/**
 * MINER game engine: pure, framework-free functions.
 *
 * Everything that decides an outcome lives here so it can move to a server
 * route unchanged.
 *
 * TODO: Move board state & pick validation to server API route (/api/move) before enabling real prizes.
 * Today the board is generated in the browser, so a determined player could read it from memory.
 * For anything of value, the server must generate the board, keep the mine positions secret, and
 * answer only "safe / mine" for each pick, signing the finished run.
 */

export const GRID_SIZE = 9;
export const TOTAL_STAGES = 30;
export const GAUNTLET_MINES = 3;

export type Tile = "gem" | "mine";

export interface Board {
  /** 1-based stage this board belongs to. */
  stage: number;
  mines: number;
  tiles: Tile[];
}

export interface PickResult {
  safe: boolean;
  index: number;
  tile: Tile;
}

/** An unbiased random integer in [0, maxExclusive) from the platform CSPRNG (rejection sampling, no modulo bias). */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) throw new RangeError("maxExclusive must be a positive integer");
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

/** Fisher–Yates shuffle driven by crypto.getRandomValues. Returns a new array. */
export function secureShuffle<T>(items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A fresh 3×3 board: `mines` mines among 9 tiles, positions shuffled with the CSPRNG. */
export function generateBoard(stage: number, mines: number = GAUNTLET_MINES): Board {
  if (mines < 1 || mines >= GRID_SIZE) throw new RangeError("mines must be between 1 and 8");
  const bits = Array.from({ length: GRID_SIZE }, (_, i) => (i < mines ? 1 : 0));
  const tiles = secureShuffle(bits).map<Tile>((b) => (b ? "mine" : "gem"));
  return { stage, mines, tiles };
}

export function evaluatePick(board: Board, index: number): PickResult {
  if (!Number.isInteger(index) || index < 0 || index >= GRID_SIZE) throw new RangeError("tile index out of range");
  const tile = board.tiles[index];
  return { safe: tile === "gem", index, tile };
}

export function mineIndices(board: Board): number[] {
  return board.tiles.flatMap((t, i) => (t === "mine" ? [i] : []));
}

/** Vault Nuggets for clearing a stage: deeper stages pay more. */
export function rewardForStage(stage: number): number {
  return stage * 10;
}

/** Total nuggets for clearing stages 1..n. */
export function rewardForRun(stagesCleared: number): number {
  return 5 * stagesCleared * (stagesCleared + 1);
}

/** Chance the next single pick is safe. */
export function stepOdds(mines: number = GAUNTLET_MINES): number {
  return (GRID_SIZE - mines) / GRID_SIZE;
}

/** Chance of clearing `stagesLeft` more boards in a row, e.g. stepOdds^30 ≈ 1 / 191,751 from the start. */
export function runOdds(stagesLeft: number, mines: number = GAUNTLET_MINES): number {
  return Math.pow(stepOdds(mines), Math.max(0, stagesLeft));
}

/** "1 in 191,751" style text. */
export function oneIn(p: number): string {
  if (p >= 1) return "certain";
  return `1 in ${Math.round(1 / p).toLocaleString("en-US")}`;
}

export interface Milestone {
  stage: number;
  name: string;
  emoji: string;
}

export const MILESTONES: readonly Milestone[] = [
  { stage: 5, name: "Bronze", emoji: "🥉" },
  { stage: 10, name: "Silver", emoji: "🥈" },
  { stage: 15, name: "Gold", emoji: "🥇" },
  { stage: 20, name: "Diamond", emoji: "💠" },
  { stage: 25, name: "Master", emoji: "🔮" },
  { stage: 30, name: "CHAMPION", emoji: "👑" },
];

/** The best milestone reached with `cleared` stages cleared, or null. */
export function milestoneFor(cleared: number): Milestone | null {
  let m: Milestone | null = null;
  for (const x of MILESTONES) if (cleared >= x.stage) m = x;
  return m;
}

// ---------- the daily theme ----------

const SHAFTS = [
  "Obsidian Shaft", "Copper Vein", "Emerald Hollow", "Sapphire Drift", "Molten Gallery", "Quartz Chamber",
  "Ironroot Tunnel", "Amethyst Deep", "Basalt Crossing", "Glowworm Grotto", "Silver Seam", "Ruby Rift",
  "Coal Kings' Pass", "Frostbite Adit", "Gilded Pit", "Topaz Stope", "Shale Spiral", "Moonstone Well",
  "Cobalt Crawl", "Jade Labyrinth", "Sulfur Sink", "Opal Undercroft", "Granite Throat", "Onyx Abyss",
];
const ACCENTS = ["#22D3EE", "#10B981", "#A78BFA", "#F472B6", "#F59E0B", "#60A5FA", "#34D399", "#FB7185"];
const EPOCH = Date.UTC(2025, 0, 1);

export interface DailyInfo {
  /** "2026-12-08", the player's local date. */
  date: string;
  /** Daily puzzle number, #1 on 2025-01-01. */
  number: number;
  title: string;
  accent: string;
}

export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function dailyInfo(d: Date = new Date()): DailyInfo {
  const date = localDateKey(d);
  const [y, m, day] = date.split("-").map(Number);
  const number = Math.floor((Date.UTC(y, m - 1, day) - EPOCH) / 86_400_000) + 1;
  return { date, number, title: SHAFTS[((number % SHAFTS.length) + SHAFTS.length) % SHAFTS.length], accent: ACCENTS[((number % ACCENTS.length) + ACCENTS.length) % ACCENTS.length] };
}

// ---------- sharing and verification ----------

/** A Wordle-style 30-cell card: 🟩 cleared, 💥 the mine, ⬛ not reached. */
export function runGrid(cleared: number, busted: boolean): string {
  const cells = Array.from({ length: TOTAL_STAGES }, (_, i) => (i < cleared ? "🟩" : i === cleared && busted ? "💥" : "⬛"));
  const rows: string[] = [];
  for (let i = 0; i < TOTAL_STAGES; i += 10) rows.push(cells.slice(i, i + 10).join(""));
  return rows.join("\n");
}

export interface ShareInput {
  daily: DailyInfo;
  cleared: number;
  busted: boolean;
  todayBest: number;
  title: string;
  verification?: string;
}

export function shareText({ daily, cleared, busted, todayBest, title, verification }: ShareInput): string {
  const m = milestoneFor(cleared);
  const head = `MINER #${daily.number} — ${daily.title} ⛏️`;
  const line = cleared >= TOTAL_STAGES ? `👑 GRAND CHAMPION 30/30` : `Run: ${cleared}/${TOTAL_STAGES}${m ? ` ${m.emoji} ${m.name}` : ""} · Today's best: ${todayBest}/${TOTAL_STAGES}`;
  const tail = [title && `“${title}”`, verification && `Code ${verification}`].filter(Boolean).join(" · ");
  return [head, line, runGrid(cleared, busted), tail].filter(Boolean).join("\n");
}

/** One record of a finished run, enough to replay and check it. */
export interface RunRecord {
  daily: number;
  /** Mine positions of every board played, in order. */
  boards: number[][];
  picks: number[];
  finishedAt: string;
}

/**
 * A victory verification code: SHA-256 over the full run (every board's mines, every pick, the time),
 * shown as MNR-XXXX-XXXX-XXXX. Client-side it proves nothing to a server; it is the hook the
 * server-signed version will replace.
 */
export async function verificationCode(run: RunRecord): Promise<string> {
  const payload = JSON.stringify(run);
  let hex: string;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const dig = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
    hex = Array.from(new Uint8Array(dig), (b) => b.toString(16).padStart(2, "0")).join("");
  } else {
    hex = Array.from({ length: 12 }, () => secureRandomInt(16).toString(16)).join("");
  }
  const s = hex.slice(0, 12).toUpperCase();
  return `MNR-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
