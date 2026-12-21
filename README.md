# Tram 47 — ترام ٤٧

A cozy, romantic, cinematic 2.5D lite life-sim set in a beautified, film-inspired 1947 Royal-era Cairo. Built in full color, experienced by default in classic black-and-white cinema monochrome (with an optional full-color mode), in both **Arabic (RTL, 1940s Egyptian dialect)** and **English**.

> *You are not saving the world. You just moved into a charming old Cairo apartment building in 1947, reading the morning newspaper for an office job, catching the tram, furnishing your room, and getting to know the neighbors.*

## Core Identity

- **Setting:** Cinematic 1947 Royal-era Cairo — inspired by classic Egyptian black-and-white films of the 1940s and early 1950s (warm, poetic, romantic, with light bureaucratic comedy), not a strict historical museum.
- **Genre:** Lite Life-Sim + Social Sim + Narrative / Visual Novel.
- **Visual Style:** Modular 3D environments with **2D characters in-world** and **2D animated avatars** during dialogue, rendered through a curated Monochrome film LUT (with optional Full Color toggle).
- **Camera:** Dual Telephoto Perspective (`FOV 22°–28°`) — **2.5D Side-Scroller** on the street and **Front-Facing 3/4 Room** inside apartments/interiors for full floor furnishing.
- **Spatial & Session Integrity:** All actions are strictly place-gated (work from the Tram 47 stop, shopping at Zamalek Furnishings on the street, newspaper at the newsstand or radio table, rest/sleep at the apartment bed, building flow via `street ↔ staircase ↔ apartment`), conversations are proximity/channel-gated with canonical NPC daily schedules, and world movement locks while any dialogue or modal session is open.
- **Narrative Engine:** Offline-first, AI-readable plain-text/JSON/Ink architecture combining `inkjs` (Layer A), conditional JSON Storylets (Layer B), a utility-scored local dialogue pool (Layer C), Event & Belief Ledgers, directional relationships, and an upcoming optional **BYOK** governed LLM realization layer.
- **Platforms:** Web-first (**Web + Mobile + PC**) from a single TypeScript codebase.

## Tech Stack

- **3D Runtime:** Babylon.js 7 (WebGL2 baseline, WebGPU optional)
- **UI & App Shell:** React 18 + TypeScript + Vite
- **State & Persistence:** Zustand + Dexie (IndexedDB) + Zod
- **Narrative:** `inkjs` + Zod-validated JSON Storylets & Utility Pools + Event/Belief Ledgers
- **Verification:** Vitest + GitHub Actions CI (`typecheck`, `test`, `build`)

## Documentation Map

- [`AGENTS.md`](AGENTS.md) — Engineering contract, spatial/session integrity laws, and workflow rules.
- [`docs/01-GAME-DESIGN.md`](docs/01-GAME-DESIGN.md) — Core fantasy, lite life-sim loop, off-site office jobs, progression arc, relationships, and EN/AR localization.
- [`docs/02-ART-AND-CAMERA.md`](docs/02-ART-AND-CAMERA.md) — Dual-camera blueprint, Telephoto Perspective, 2D-in-3D integration, Color Master → Monochrome LUT, and soundscape.
- [`docs/03-DIALOGUE-AND-NARRATIVE.md`](docs/03-DIALOGUE-AND-NARRATIVE.md) — Hybrid Contextual Narrative Engine (Ink + Storylets + Utility Pool + optional BYOK) and content schemas.
- [`docs/04-TECHNICAL-ARCHITECTURE-AND-SPIKE-01.md`](docs/04-TECHNICAL-ARCHITECTURE-AND-SPIKE-01.md) — React/Babylon.js boundary, cross-platform strategy, and Technical Spike 01 specification.

## Roadmap & Project Status

- **Phase 0 — Foundation Docs:** Complete (`T-01`).
- **Phase 1 — Technical Spike 01:** Complete (`T-02`–`T-07`) — 2.5D Street, 3/4 Apartment, Monochrome LUT + Full Color toggle, grounded 2D sprites, EN/AR RTL HUD.
- **Phase 2 — Core Loop & Systems Hardening:** Complete (`T-08`–`T-11` + Systems Hardening + GitHub Actions CI) — 5-slot dynamic clock/lighting, 1947 Newspaper & Classifieds, Off-Site Office Desk Shift, Zamalek Furnishings Showroom, 3 offline Dexie save slots, place-gated walk-to-interact, proximity/channel gating, and session input lock.
- **Phase 3 — Living Cast & Narrative Engine:** In Progress
  - `T-12` (**Done**): `inkjs` Layer A (`story/{ar,en}/arrival_amm_hassan.ink`), conditional JSON Storylets Layer B, Event & Belief Ledgers, directional relationships, and 3-Layer Story Director.
  - `T-13` (**Done**): 1947 Cairo Building Staircase Hub (`street ↔ staircase ↔ apartment`), Madame Amina & Nadia with canonical daily schedules (`src/sim/schedules.ts`), grounded 2D sprites, expressive 2D SVG portraits, Nadia AR/EN Ink scenes (`story/{ar,en}/meet_nadia_tram.ink`), and new Storylets/Pools.
  - `T-14` (**Next**): Optional BYOK Governed LLM Realization Layer with Zod validation & 1947 era lock.
- **Phase 4 — Polish & Ship:** Backlog (`T-15` 1947 Cairo soundscape & curated textures, `T-16` rentable neighborhood shopfront & Web/Mobile/PC builds).
