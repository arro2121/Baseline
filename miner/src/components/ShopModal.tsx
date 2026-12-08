"use client";

import { useEffect, useState } from "react";
import { Check, Coins, Crown, Lock, X } from "lucide-react";
import { THEMES, TITLES } from "@/lib/cosmetics";
import type { SaveData } from "@/lib/storage";

interface Props {
  save: SaveData;
  onClose: () => void;
  onBuyTheme: (id: string) => void;
  onEquipTheme: (id: string) => void;
  onBuyTitle: (id: string) => void;
  onEquipTitle: (id: string) => void;
}

type Tab = "themes" | "titles" | "fame";

export default function ShopModal({ save, onClose, onBuyTheme, onEquipTheme, onBuyTitle, onEquipTitle }: Props) {
  const [tab, setTab] = useState<Tab>("themes");

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const Price = ({ p }: { p: number }) => (
    <span className="inline-flex items-center gap-1 font-bold tabular-nums text-amber-400">
      <Coins className="h-3.5 w-3.5" />
      {p.toLocaleString()}
    </span>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="The Vault shop">
      <div className="modal-in flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#131A2A] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
          <div>
            <h2 className="text-lg font-black tracking-wide text-white">The Vault</h2>
            <p className="text-xs text-slate-400">Cosmetic only: nothing here changes the 3-mine odds.</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-amber-500/10 px-3 py-1 text-sm">
              <Price p={save.nuggets} />
            </span>
            <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close shop">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 px-5 pt-3">
          {(["themes", "titles", "fame"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wider transition ${tab === t ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"}`}
            >
              {t === "themes" ? "Tile themes" : t === "titles" ? "Titles" : "Hall of Fame"}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {tab === "themes" &&
            THEMES.map((t) => {
              const owned = save.unlockedThemes.includes(t.id);
              const active = save.activeTheme === t.id;
              const afford = save.nuggets >= t.price;
              return (
                <div key={t.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${active ? "border-emerald-400/60 bg-emerald-400/5" : "border-white/5 bg-white/[0.02]"}`}>
                  <div className="grid h-12 w-12 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-xl">
                    {[0, 1, 1, 0].map((k, i) => (
                      <span key={i} style={{ background: t.swatch[k] }} />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white">{t.name}</div>
                    <div className="text-xs">{t.price === 0 ? <span className="text-slate-400">Free</span> : <Price p={t.price} />}</div>
                  </div>
                  {active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                      <Check className="h-4 w-4" /> Equipped
                    </span>
                  ) : owned ? (
                    <button onClick={() => onEquipTheme(t.id)} className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">
                      Equip
                    </button>
                  ) : (
                    <button
                      onClick={() => afford && onBuyTheme(t.id)}
                      disabled={!afford}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-black hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-white/5 disabled:text-slate-500"
                    >
                      {afford ? "Unlock" : <><Lock className="h-3.5 w-3.5" /> Locked</>}
                    </button>
                  )}
                </div>
              );
            })}

          {tab === "titles" &&
            TITLES.map((t) => {
              const owned = save.unlockedTitles.includes(t.id);
              const active = save.activeTitle === t.id;
              const afford = save.nuggets >= t.price;
              return (
                <div key={t.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${active ? "border-emerald-400/60 bg-emerald-400/5" : "border-white/5 bg-white/[0.02]"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white">“{t.name}”</div>
                    <div className="text-xs">{t.price === 0 ? <span className="text-slate-400">Free · shown on your share card</span> : <Price p={t.price} />}</div>
                  </div>
                  {active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                      <Check className="h-4 w-4" /> Equipped
                    </span>
                  ) : owned ? (
                    <button onClick={() => onEquipTitle(t.id)} className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">
                      Equip
                    </button>
                  ) : (
                    <button
                      onClick={() => afford && onBuyTitle(t.id)}
                      disabled={!afford}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-black hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-white/5 disabled:text-slate-500"
                    >
                      {afford ? "Unlock" : <><Lock className="h-3.5 w-3.5" /> Locked</>}
                    </button>
                  )}
                </div>
              );
            })}

          {tab === "fame" &&
            (save.championships.length ? (
              save.championships
                .slice()
                .reverse()
                .map((c) => (
                  <div key={c.code} className="flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/5 p-3">
                    <Crown className="h-6 w-6 shrink-0 text-amber-400" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-white">GRAND CHAMPION · MINER #{c.daily}</div>
                      <div className="truncate text-xs text-slate-400">
                        {new Date(c.at).toLocaleString()} · “{c.title}”
                      </div>
                      <div className="font-mono text-xs text-amber-300">{c.code}</div>
                    </div>
                  </div>
                ))
            ) : (
              <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-6 text-center text-sm text-slate-400">
                <Crown className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                No champions yet. Survive all 30 boards (about 1 in 191,751) to be carved in here forever.
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
