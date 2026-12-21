# 04 — Technical Architecture & Technical Spike 01 (Tram 47)

## 1. Cross-Platform Stack (Web + Mobile + PC)

`tram-47` targets **Browser (Web)**, **Mobile**, and **Desktop (PC / Steam)** from a single TypeScript codebase:

| Layer | Technology | Rationale |
|---|---|---|
| **3D Engine** | **Babylon.js** (WebGL2 baseline, WebGPU optional) | Full 3D scene/camera/lighting/post-processing/glTF support with native TypeScript ergonomics and strong browser performance. |
| **UI & Overlay** | **React + TypeScript + Tailwind CSS** | Fast iteration for UI-heavy life-sim surfaces (newspaper, office desk, dialogue box, inventory, settings) with native **RTL/LTR** CSS support. |
| **Build & Test** | **Vite + Vitest** | Instant HMR during development, fast production bundling, and automated unit tests for simulation & narrative invariants. |
| **State & Saves** | **Zustand + Dexie (IndexedDB)** | Clean reactive bridge for UI + reliable offline local save slots. |
| **Validation** | **Zod** | Runtime validation for all authored JSON pools, saves, and optional BYOK LLM responses. |
| **Narrative** | **`inkjs` + Custom CNE Modules** | Plain-text Ink stories + lightweight TypeScript utility pool and storylet director. |
| **Packaging** | **Static Web / Capacitor (Mobile) / Tauri (PC)** | One build pipeline shipping to itch.io/web, mobile wrappers, and native-feeling desktop apps. |

---

## 2. Strict Architecture Boundary (React vs. Babylon.js)

To prevent frame drops and tangled state:
- **Babylon.js (`src/world/`)** owns the `Engine`, `Scene`, `TelephotoCamera`, lights, Monochrome/Color post-process pipeline, 3D modular geometry, 2D character sprites, and click/touch raycasting.
- **Pure Simulation (`src/sim/`)** owns time slots, money, jobs, apartment inventory, character schedules, belief ledger, and narrative selection. It has **zero dependency on React or Babylon.js**, making it 100% unit-testable.
- **React (`src/ui/`)** subscribes to discrete UI slices in Zustand (`activeDialogue`, `currentLocation`, `visualMode`, `language`, `hudState`). Per-frame position/animation updates never trigger React re-renders.

```text
┌──────────────────────────────────────────────────────────┐
│  React UI (src/ui) — HUD, Dialogue, Newspaper, Desk, RTL │
└──────────────────────────▲───────────────────────────────┘
                           │ Discrete State / Commands (Zustand)
┌──────────────────────────▼───────────────────────────────┐
│  Pure Simulation & CNE (src/sim, src/narrative)          │
│  Clock · Economy · Beliefs · Ink · Utility Pool · BYOK   │
└──────────────────────────▲───────────────────────────────┘
                           │ Scene Commands / Interaction Events
┌──────────────────────────▼───────────────────────────────┐
│  Babylon.js World (src/world) — WebGL2 / WebGPU          │
│  3D Street & 3/4 Room · 2D Sprites · Monochrome LUT      │
└──────────────────────────────────────────────────────────┘
```

---

## 3. Technical Spike 01 — Scope & Acceptance Criteria

Before building full life-sim systems (jobs, economy, schedules, or BYOK), **Spike 01** proves the core visual feel, dual-camera transition, 2D-in-3D grounding, and bilingual UI in one small, playable build.

### Deliverables for Spike 01
1. **Project Scaffold:** Vite + React + TypeScript + Tailwind + Babylon.js + Zustand + Zod + Vitest + EN/AR (`ltr`/`rtl`) i18n toggle.
2. **Scene A — 1947 Cairo Street (2.5D Side-Scroller):**
   - Telephoto Perspective camera (`FOV ~24°`) following the player smoothly along X with clamped bounds.
   - Modular 3D near-side building facade (building entrance + café/pharmacy storefront), cobblestone street + tram tracks, atmospheric far-side building silhouettes, and warm streetlamps.
   - Click/tap-to-walk + Keyboard (`A`/`D` or Arrows) + Mobile-friendly touch controls.
3. **Scene B — Player's Apartment (Front-Facing 3/4 Room):**
   - Seamless transition when interacting with the building door.
   - 3D room (back + side walls, patterned floor, window with moonlight/daylight, bed, small table, radio) viewed from an elevated Front-Facing 3/4 camera.
   - Basic furniture placement test (toggle/move 1–2 props on a floor grid).
4. **2D-in-3D Character Grounding:**
   - Stylized 2D player character & 1 neighbor NPC (e.g., *Amm Hassan* the doorman) with soft contact shadows and scene-reactive lighting.
5. **Monochrome ↔ Full Color Toggle:**
   - Curated Monochrome post-process active by default (tuned luminance contrast + subtle grain).
   - Live HUD button to switch between **Monochrome** and **Full Color** without reloading.
6. **Bilingual Dialogue Overlay Test:**
   - Interacting with the NPC opens a framed dialogue bar with a 2D portrait, reading from a sample JSON utility-pool file in both **Arabic (RTL)** and **English (LTR)**.

### Acceptance Gate (Pass/Fail)
- [ ] Street reads as a cinematic 1947 film frame, not a flat stage cutout.
- [ ] 2D characters feel grounded on the sidewalk/floor in both Monochrome and Full Color.
- [ ] Apartment 3/4 camera feels spacious and comfortable for furniture placement.
- [ ] Switching `AR (RTL)` ↔ `EN (LTR)` and `Monochrome` ↔ `Color` works instantaneously with zero layout glitches.
- [ ] Runs smoothly on desktop and mobile viewports via WebGL2 (`npm run build` and `npm run test` green).
