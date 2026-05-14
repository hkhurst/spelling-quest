# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Spelling Quest is a browser-based spelling test game for two children with a parent admin panel and a Canvas-based platformer reward game. No build step — open `SpellingQuest.html` directly in any browser.

## Running the App

Open `SpellingQuest.html` in a browser. It loads React 18, ReactDOM, and Babel via CDN and transpiles JSX in-browser at runtime. The Web Speech API is used for text-to-speech — Chrome/Safari work best; Firefox may have TTS quirks.

## Files

- `SpellingQuest.html` — the canonical, self-contained app. All code lives inside a `<script type="text/babel">` tag.
- `SpellingQuest.jsx` — identical logic as a named React export (for use in an external React project). Keep the two in sync when making changes.

## Architecture

Everything is one file with a flat component list. Navigation is driven by a `screen` string in root state — there is no router. Screens: `home → profile → test → arcade → game`, with `adminlogin → admin` as a side branch.

**Key architectural decision:** All test state (`ts`) is owned by the root `SpellingQuest` component, not `TestScreen`. This allows a child to navigate to the platformer game mid-test and return without losing progress. `patchTs` is a partial-update helper passed down as a prop.

**Persistence:** All data is stored in `localStorage` under the key `spellingQuest_v4`. The shape is `{ profiles: { child1: {...}, child2: {...} } }` where each profile holds `name`, `coins`, `wordBanks` (array of `{ week, words[] }`), and `coinHistory`.

## Game Logic

**Coin earning (per word per round):**
- 3 coins — correct on first attempt
- 2 coins — correct on second attempt
- 1 coin — correct on third+ attempt
- 0 coins — skipped or never correct

**Lives formula:** `Math.max(1, Math.floor(coins / 3))`, plus 1 bonus life for a perfect-score test (every word correct first attempt across all 3 rounds).

**Test rounds:**
1. Round 1 — word shown visually + spoken, then hidden; child types from memory
2. Round 2 — word spoken only
3. Round 3 — word spoken only (final challenge)

Between rounds 1→2 and 2→3 a break screen offers "Play a Game Now" which awards round coins immediately and sets `fromTest = true` so returning from the game resumes the test.

**Do-overs:** Each test starts with 3 free do-overs (increment `attempts` on the score entry, clear input, retry). Additional do-overs cost 10 coins each from the Arcade.

## Styling

All styles are inline React style objects defined in the `S` constant (component-level styles) and `J` constant (colour palette). Tailwind is loaded via CDN but is barely used — nearly all styling goes through `S`/`J`.

## Admin

Password is hardcoded as `parent123` (`ADMIN_PASSWORD` constant). The admin panel has four tabs: word management (single/bulk add by week label), test builder (custom word selection), child name editor, and coin manager (add/reset balances).

## Platformer Game

`GameCanvas` runs a `requestAnimationFrame` loop entirely inside a `useEffect`. All game state (player, enemies, coins, camera) is local mutable variables inside the effect closure — not React state — for performance. React state (`score`, `timeLeft`, `livesDisplay`, `gamePhase`) is updated via `setX` calls from within the loop. The canvas is 700×320. World width is 3200px; camera auto-scrolls at 2.2px/frame.
