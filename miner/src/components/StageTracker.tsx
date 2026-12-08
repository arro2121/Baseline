"use client";

import { MILESTONES, TOTAL_STAGES, oneIn, runOdds, stepOdds } from "@/lib/gameEngine";

interface Props {
  /** Stages cleared in this run (0–30). */
  cleared: number;
  /** The stage being played (1–30). */
  stage: number;
  mines: number;
  busted: boolean;
}

export default function StageTracker({ cleared, stage, mines, busted }: Props) {
  const next = stepOdds(mines);
  const finish = runOdds(TOTAL_STAGES - cleared, mines);
  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-end justify-between gap-2">
        <div className="leading-none">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Stage</span>
          <div className="text-2xl font-black tabular-nums text-white">
            {Math.min(stage, TOTAL_STAGES)}
            <span className="text-base font-bold text-slate-500">/{TOTAL_STAGES}</span>
          </div>
        </div>
        <div className="text-right text-[11px] leading-tight text-slate-400">
          <div>
            <span className="font-bold text-emerald-400 tabular-nums">{(next * 100).toFixed(1)}%</span> next step
          </div>
          <div>
            Finish from here: <span className="font-semibold text-slate-200 tabular-nums">{cleared >= TOTAL_STAGES ? "done!" : oneIn(finish)}</span>
          </div>
        </div>
      </div>

      {/* thirty segments: cleared, current, ahead */}
      <div className="flex h-3 w-full gap-[2px]" aria-label={`${cleared} of ${TOTAL_STAGES} stages cleared`}>
        {Array.from({ length: TOTAL_STAGES }, (_, i) => {
          const n = i + 1;
          const done = n <= cleared;
          const current = n === cleared + 1 && !busted;
          const boom = busted && n === cleared + 1;
          const milestone = n % 5 === 0;
          return (
            <span
              key={n}
              className={`relative flex-1 rounded-[3px] transition-all duration-300 ${
                boom ? "bg-red-500 shadow-[0_0_10px_#ef4444]" : done ? "bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]" : current ? "animate-pulse bg-white/40" : "bg-white/[0.07]"
              } ${milestone ? "outline outline-1 outline-offset-1 outline-white/15" : ""}`}
            />
          );
        })}
      </div>

      {/* milestone badges */}
      <div className="mt-2 grid grid-cols-6 gap-1">
        {MILESTONES.map((m) => {
          const got = cleared >= m.stage;
          return (
            <div
              key={m.stage}
              className={`flex flex-col items-center rounded-lg border px-0.5 py-1 text-center transition-all duration-300 ${
                got ? "border-[var(--accent)]/60 bg-[var(--accent)]/10 text-white" : "border-white/5 bg-white/[0.02] text-slate-500"
              }`}
            >
              <span className={`text-sm leading-none ${got ? "" : "opacity-40 grayscale"}`}>{m.emoji}</span>
              <span className="mt-0.5 text-[9px] font-bold uppercase leading-none tracking-wide">{m.name}</span>
              <span className="text-[9px] leading-none tabular-nums opacity-70">{m.stage}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
