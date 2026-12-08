"use client";

import { useEffect, useState } from "react";
import { Check, Coins, Copy, Crown, RotateCcw, Share2 } from "lucide-react";
import { TOTAL_STAGES, milestoneFor, type DailyInfo } from "@/lib/gameEngine";

export interface RunSummary {
  kind: "bust" | "win";
  practice: boolean;
  mines: number;
  cleared: number;
  nuggets: number;
  todayBest: number;
  allTimeBest: number;
  newTodayBest: boolean;
  newAllTimeBest: boolean;
  /** Only for a 30/30 run. */
  code?: string;
  at?: string;
}

interface Props {
  run: RunSummary;
  daily: DailyInfo;
  shareCard: string;
  onPlayAgain: () => void;
}

/** Copy text, falling back to a hidden textarea where the async clipboard API is unavailable. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function ResultModal({ run, daily, shareCard, onPlayAgain }: Props) {
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const win = run.kind === "win";
  const m = milestoneFor(run.cleared);

  // Space or Enter plays again instantly
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        onPlayAgain();
      }
    };
    const id = window.setTimeout(() => window.addEventListener("keydown", k), 250);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", k);
    };
  }, [onPlayAgain]);

  const copy = async () => {
    setCopied((await copyText(shareCard)) ? "ok" : "fail");
    window.setTimeout(() => setCopied(""), 1800);
  };
  const share = async () => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ text: shareCard });
        return;
      } catch {
        // cancelled or unsupported: fall back to copying
      }
    }
    void copy();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label={win ? "Grand Champion" : "Run over"}>
      <div className={`modal-in w-full max-w-sm overflow-hidden rounded-3xl border bg-[#131A2A] shadow-2xl ${win ? "border-amber-400/60 shadow-amber-500/20" : "border-white/10"}`}>
        <div className={`px-6 pb-4 pt-6 text-center ${win ? "bg-gradient-to-b from-amber-500/20 to-transparent" : "bg-gradient-to-b from-red-500/15 to-transparent"}`}>
          {win ? (
            <>
              <Crown className="mx-auto h-14 w-14 text-amber-400 drop-shadow-[0_0_18px_#f59e0b]" />
              <h2 className="mt-2 bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-3xl font-black tracking-wider text-transparent">GRAND CHAMPION</h2>
              <p className="mt-1 text-sm text-amber-100/80">30 boards in a row. About 1 in 191,751. You are in the Hall of Fame forever.</p>
            </>
          ) : (
            <>
              <div className="text-5xl">💥</div>
              <h2 className="mt-1 text-2xl font-black text-white">Busted on Stage {run.cleared + 1}</h2>
              <p className="mt-1 text-sm text-slate-400">
                {run.cleared === 0 ? "Straight into a mine. Shake it off." : `You cleared ${run.cleared} board${run.cleared === 1 ? "" : "s"}${m ? ` and reached ${m.emoji} ${m.name}` : ""}.`}
              </p>
            </>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 px-5">
          <Stat label="This run" value={`${run.cleared}/${TOTAL_STAGES}`} hot={win} />
          {run.practice ? (
            <Stat label="Mode" value={`${run.mines} mine${run.mines > 1 ? "s" : ""}`} />
          ) : (
            <Stat label="Today's best" value={`${run.todayBest}/${TOTAL_STAGES}`} hot={run.newTodayBest} badge={run.newTodayBest ? "NEW" : undefined} />
          )}
          {run.practice ? (
            <Stat label="Practice" value="no stats" />
          ) : (
            <Stat label="All-time" value={`${run.allTimeBest}/${TOTAL_STAGES}`} hot={run.newAllTimeBest} badge={run.newAllTimeBest ? "RECORD" : undefined} />
          )}
        </div>

        {!run.practice && (
          <div className="mx-5 mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/10 py-2 text-sm font-bold text-amber-400">
            <Coins className="h-4 w-4" /> +{run.nuggets.toLocaleString()} Vault Nuggets
          </div>
        )}

        {win && run.code && (
          <div className="mx-5 mt-2 rounded-xl border border-amber-400/30 bg-black/30 p-3 text-center">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300/80">Victory verification code</div>
            <div className="font-mono text-lg font-bold tracking-wider text-amber-200">{run.code}</div>
            <div className="text-[11px] text-slate-400">{run.at ? new Date(run.at).toLocaleString() : ""} · MINER #{daily.number}</div>
          </div>
        )}

        <pre className="mx-5 mt-3 whitespace-pre-wrap rounded-xl bg-black/30 p-3 text-center font-sans text-[11px] leading-snug text-slate-300">{shareCard}</pre>

        <div className="grid grid-cols-2 gap-2 px-5 pt-3">
          <button onClick={copy} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-bold text-white hover:bg-white/15">
            {copied === "ok" ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied === "ok" ? "Copied!" : copied === "fail" ? "Copy failed" : "Copy card"}
          </button>
          <button onClick={share} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-bold text-white hover:bg-white/15">
            <Share2 className="h-4 w-4" /> Share run
          </button>
        </div>
        <div className="p-5 pt-2">
          <button
            onClick={onPlayAgain}
            autoFocus
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-base font-black uppercase tracking-wider text-black shadow-[0_6px_0_#047857] transition active:translate-y-1 active:shadow-[0_2px_0_#047857] hover:bg-emerald-400"
          >
            <RotateCcw className="h-5 w-5" /> Play again
          </button>
          <p className="mt-2 text-center text-[11px] text-slate-500">Press Space or Enter</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hot, badge }: { label: string; value: string; hot?: boolean; badge?: string }) {
  return (
    <div className={`relative rounded-xl border px-2 py-2 text-center ${hot ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/5 bg-white/[0.03]"}`}>
      {badge && <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-400 px-1.5 text-[9px] font-black text-black">{badge}</span>}
      <div className="text-lg font-black tabular-nums text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
    </div>
  );
}
