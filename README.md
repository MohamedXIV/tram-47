# Tram 47 — ترام ٤٧

A cozy, romantic, cinematic 2.5D lite life-sim set in a beautified, film-inspired 1947 Royal-era Cairo. Built in full color, experienced by default in classic black-and-white cinema monochrome (with an optional full-color mode), in both **Arabic (RTL, 1940s Egyptian dialect)** and **English**.

> *You are not saving the world. You just moved into a charming old Cairo apartment building in 1947, reading the morning newspaper for an office job, catching the tram, furnishing your room, and getting to know the neighbors.*

## Core Identity

- **Setting:** Cinematic 1947 Royal-era Cairo — inspired by classic Egyptian black-and-white films of the 1940s and early 1950s (warm, poetic, romantic, with light bureaucratic comedy), not a strict historical museum.
- **Genre:** Lite Life-Sim + Social Sim + Narrative / Visual Novel.
- **Visual Style:** Modular 3D environments with **2D characters in-world** and **2D animated avatars** during dialogue, rendered through a curated Monochrome film LUT (with optional Full Color toggle).
- **Camera:** Dual Telephoto Perspective (`FOV 22°–28°`) — **2.5D Side-Scroller** on the street and **Front-Facing 3/4 Room** inside apartments/interiors for full floor furnishing.
- **Narrative Engine:** Offline-first, AI-readable plain-text/JSON/Ink architecture combining a utility-scored local dialogue pool, conditional storylets, authored Ink scenes, and an optional **BYOK (Bring Your Own Key)** governed LLM realization layer.
- **Platforms:** Web-first (**Web + Mobile + PC**) from a single TypeScript codebase.

## Planned Tech Stack

- **3D Runtime:** Babylon.js (WebGL2 baseline, WebGPU optional)
- **UI & App Shell:** React + TypeScript + Vite + Tailwind CSS
- **State & Persistence:** Zustand + Dexie (IndexedDB) + Zod
- **Narrative:** `inkjs` + schema-validated JSON Storylets & Utility Pools + optional BYOK LLM adapter
- **Packaging:** Web (itch.io / browser), Mobile (Capacitor / PWA), Desktop (Tauri)

## Documentation Map

- [`AGENTS.md`](AGENTS.md) — Engineering contract, design laws, and workflow rules for AI agents and contributors.
- [`docs/01-GAME-DESIGN.md`](docs/01-GAME-DESIGN.md) — Core fantasy, lite life-sim loop, off-site office jobs, progression arc, relationships, and EN/AR localization.
- [`docs/02-ART-AND-CAMERA.md`](docs/02-ART-AND-CAMERA.md) — Dual-camera blueprint, Telephoto Perspective, 2D-in-3D integration, Color Master → Monochrome LUT, and soundscape.
- [`docs/03-DIALOGUE-AND-NARRATIVE.md`](docs/03-DIALOGUE-AND-NARRATIVE.md) — Hybrid Contextual Narrative Engine (Ink + Storylets + Utility Pool + optional BYOK) and content schemas.
- [`docs/04-TECHNICAL-ARCHITECTURE-AND-SPIKE-01.md`](docs/04-TECHNICAL-ARCHITECTURE-AND-SPIKE-01.md) — React/Babylon.js boundary, cross-platform strategy, and Technical Spike 01 specification.

## Project Status

**Phase 0 — Documentation & Architecture Complete.**  
Next milestone: **Technical Spike 01** (Babylon.js + React + TypeScript scaffold with 2.5D street, 3/4 apartment, 2D character movement, Monochrome/Color toggle, and EN/AR RTL dialogue overlay).
