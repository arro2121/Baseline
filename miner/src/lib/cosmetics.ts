/** Purely cosmetic unlocks. Nothing here can change the odds: boards come only from gameEngine.generateBoard. */

export interface TileTheme {
  id: string;
  name: string;
  price: number;
  /** Swatch colours for the shop preview. */
  swatch: [string, string];
  /** The face-down tile. */
  face: string;
  /** Hover / focus ring on a face-down tile. */
  hover: string;
  /** A revealed gem. */
  gem: string;
  /** A revealed mine. */
  mine: string;
  /** Font override (e.g. pixel look for the GameBoy theme). */
  font?: string;
}

export const THEMES: readonly TileTheme[] = [
  {
    id: "slate",
    name: "Default Slate",
    price: 0,
    swatch: ["#1E293B", "#334155"],
    face: "bg-gradient-to-br from-slate-600 to-slate-800 border-slate-500/60 shadow-[inset_0_2px_0_rgba(255,255,255,0.12),0_6px_0_#0f172a]",
    hover: "hover:from-slate-500 hover:to-slate-700 focus-visible:ring-cyan-400",
    gem: "bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 border-emerald-400/70 text-emerald-300",
    mine: "bg-gradient-to-br from-red-600/40 to-red-900/60 border-red-500/80 text-red-300",
  },
  {
    id: "neon",
    name: "Neon Cyber",
    price: 300,
    swatch: ["#0B1022", "#22D3EE"],
    face: "bg-gradient-to-br from-[#0b1430] to-[#120a2a] border-cyan-400/70 shadow-[0_0_14px_rgba(34,211,238,0.35),inset_0_0_12px_rgba(168,85,247,0.25)]",
    hover: "hover:border-fuchsia-400 hover:shadow-[0_0_22px_rgba(232,121,249,0.55)] focus-visible:ring-fuchsia-400",
    gem: "bg-[#06202a] border-cyan-300 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.6)]",
    mine: "bg-[#2a0614] border-pink-500 text-pink-300 shadow-[0_0_18px_rgba(236,72,153,0.6)]",
  },
  {
    id: "molten",
    name: "Molten Gold",
    price: 900,
    swatch: ["#78350F", "#F59E0B"],
    face: "bg-gradient-to-br from-amber-500 to-orange-800 border-amber-300/70 shadow-[inset_0_2px_0_rgba(255,255,255,0.35),0_6px_0_#451a03]",
    hover: "hover:from-amber-400 hover:to-orange-700 focus-visible:ring-amber-300",
    gem: "bg-gradient-to-br from-yellow-200/30 to-amber-500/30 border-yellow-300 text-yellow-200",
    mine: "bg-gradient-to-br from-red-700/60 to-stone-900 border-orange-600 text-orange-300",
  },
  {
    id: "emerald",
    name: "Emerald Cave",
    price: 2000,
    swatch: ["#064E3B", "#34D399"],
    face: "bg-gradient-to-br from-emerald-700 to-teal-950 border-emerald-400/50 shadow-[inset_0_2px_0_rgba(167,243,208,0.25),0_6px_0_#022c22]",
    hover: "hover:from-emerald-600 hover:to-teal-900 focus-visible:ring-emerald-300",
    gem: "bg-gradient-to-br from-emerald-300/30 to-lime-400/20 border-lime-300 text-lime-200",
    mine: "bg-gradient-to-br from-rose-700/50 to-emerald-950 border-rose-500 text-rose-300",
  },
  {
    id: "gameboy",
    name: "Retro GameBoy",
    price: 4000,
    swatch: ["#0F380F", "#9BBC0F"],
    face: "bg-[#8bac0f] border-[#306230] shadow-[0_6px_0_#0f380f] !rounded-md",
    hover: "hover:bg-[#9bbc0f] focus-visible:ring-[#9bbc0f]",
    gem: "bg-[#9bbc0f] border-[#0f380f] text-[#0f380f] !rounded-md",
    mine: "bg-[#306230] border-[#0f380f] text-[#9bbc0f] !rounded-md",
    font: "font-mono tracking-widest",
  },
];

export interface PlayerTitle {
  id: string;
  name: string;
  price: number;
}

export const TITLES: readonly PlayerTitle[] = [
  { id: "rookie", name: "Rookie Digger", price: 0 },
  { id: "tunnel", name: "Tunnel Rat", price: 150 },
  { id: "hound", name: "Gem Hound", price: 500 },
  { id: "walker", name: "Shaft Walker", price: 1200 },
  { id: "delver", name: "Deep Delver", price: 3000 },
  { id: "whisper", name: "Mine Whisperer", price: 6000 },
  { id: "legend", name: "Obsidian Legend", price: 12000 },
];

export const themeById = (id: string): TileTheme => THEMES.find((t) => t.id === id) ?? THEMES[0];
export const titleById = (id: string): PlayerTitle => TITLES.find((t) => t.id === id) ?? TITLES[0];
