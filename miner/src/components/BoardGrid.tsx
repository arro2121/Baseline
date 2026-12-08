"use client";

import { Bomb, Gem } from "lucide-react";
import type { Tile } from "@/lib/gameEngine";
import type { TileTheme } from "@/lib/cosmetics";
import { sound } from "@/lib/soundEngine";

interface Props {
  tiles: Tile[];
  /** The tile the player picked on this board, or null before the pick. */
  picked: number | null;
  /** Show every tile face up (after a pick). */
  revealAll: boolean;
  disabled: boolean;
  theme: TileTheme;
  /** Changes for each new board so the tiles deal in again. */
  boardKey: string;
  onPick: (index: number) => void;
}

/** Keyboard labels in reading order: 1 top-left … 9 bottom-right. */
const KEY_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export default function BoardGrid({ tiles, picked, revealAll, disabled, theme, boardKey, onPick }: Props) {
  return (
    <div className="grid w-full grid-cols-3 gap-[clamp(8px,2.4vmin,16px)]" role="grid" aria-label="Mine board: pick one tile">
      {tiles.map((tile, i) => {
        const isPicked = picked === i;
        const shown = isPicked || revealAll;
        const dim = revealAll && !isPicked;
        const label = shown ? (tile === "gem" ? "Gem" : "Mine") : `Tile ${i + 1}, hidden`;
        return (
          <button
            key={`${boardKey}-${i}`}
            type="button"
            role="gridcell"
            aria-label={label}
            disabled={disabled || shown}
            onClick={() => onPick(i)}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !disabled && !shown) sound.hover();
            }}
            className={`flip-card tile-deal aspect-square select-none rounded-2xl outline-none focus-visible:ring-4 ${shown ? "is-flipped" : ""} ${dim ? "is-dim" : ""} ${isPicked ? "is-picked" : ""} ${disabled && !shown ? "cursor-default" : "cursor-pointer"}`}
            style={{ animationDelay: `${i * 28}ms`, transitionDelay: isPicked ? "0ms" : `${120 + i * 22}ms` }}
          >
            <span className="flip-inner">
              {/* face down */}
              <span className={`flip-face flex items-center justify-center rounded-2xl border-2 transition-colors ${theme.face} ${disabled ? "" : theme.hover} ${theme.font ?? ""}`}>
                <span className="text-[clamp(14px,3.4vmin,22px)] font-black text-white/25">{KEY_LABELS[i]}</span>
              </span>
              {/* face up */}
              <span className={`flip-face flip-back flex items-center justify-center rounded-2xl border-2 ${tile === "gem" ? theme.gem : theme.mine}`}>
                {tile === "gem" ? (
                  <Gem className={`h-[45%] w-[45%] drop-shadow-[0_0_12px_currentColor] ${isPicked ? "gem-pop" : ""}`} strokeWidth={1.8} />
                ) : (
                  <Bomb className={`h-[45%] w-[45%] drop-shadow-[0_0_12px_currentColor] ${isPicked ? "mine-pop" : ""}`} strokeWidth={1.8} />
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
