# MINER: the 30-Board Gauntlet

A mobile-first push-your-luck arcade game. Each 3×3 board hides 6 gems and 3 mines; pick one tile.
Survive 30 boards in a row, about 1 in 191,751, to become a Grand Champion.

Built with Next.js (App Router), TypeScript, Tailwind CSS and Lucide icons. No audio files: every sound is
synthesised with the Web Audio API.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # type-check, lint and build for production
npm start
```

## Controls

- **1–9** pick a tile in reading order (1 is top-left). The **numpad** follows its own layout (7-8-9 is the top row).
- **Space** or **Enter** plays again from the result screen.
- **M** mutes. **Esc** closes the shop.
- Touch and mouse work everywhere.

## Layout

| Path | What it does |
|---|---|
| `src/lib/gameEngine.ts` | Pure game rules: CSPRNG Fisher–Yates boards (`crypto.getRandomValues`, no modulo bias), pick evaluation, rewards (`stage × 10` Nuggets), odds, milestones, the daily theme, share cards and the victory verification code. |
| `src/lib/soundEngine.ts` | Web Audio synth: hover tick, tile flip, a gem chime that rises a semitone per stage, the stage 15+ heartbeat, explosion, coin and the 30/30 fanfare. |
| `src/lib/storage.ts` | Typed `localStorage` save: Nuggets, today's best and attempts (reset on the local date), all-time best, unlocked cosmetics, mute and the Hall of Fame. |
| `src/lib/cosmetics.ts` | Tile themes and player titles. Cosmetic only: nothing here touches the odds. |
| `src/components/Game.tsx` | The run loop, the Daily Gauntlet and Practice tabs, the header, keyboard, heartbeat, shake and crimson flash. |
| `src/components/BoardGrid.tsx` | The 3D-flip 3×3 grid. |
| `src/components/StageTracker.tsx` | 30-segment progress bar, milestone badges, next-step and finish odds. |
| `src/components/ShopModal.tsx` | The Vault: themes, titles and the Hall of Fame. |
| `src/components/ResultModal.tsx` | Bust and Grand Champion screens, the share card, copy and share. |
| `src/components/Confetti.tsx` | The 30/30 confetti (canvas, no dependency). |

## Before real prizes

Board generation and pick checking run in the browser today, so a determined player could read the mines
from memory. `gameEngine.ts` carries a `TODO` marking where a server route (`/api/move`) must take over:
generate and keep the board server-side, answer only safe/mine per pick, and sign finished runs. The
verification code shown on a 30/30 win is a SHA-256 of the full run, the hook a server-signed code will replace.
