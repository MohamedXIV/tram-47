# AGENTS.md — Tram 47 (Read First, Every Session)

> Living rules for all human-directed AI agents working on `tram-47`.  
> If a rule below contradicts an explicit user instruction in the current session, the user wins — state the override explicitly and update the owning doc in the same change.

## 1. Product Identity (Do Not Regress)

`tram-47` is a **cinematic 2.5D lite life-sim** set in an idealized, film-inspired **1947 Royal-era Cairo**, targeting **Web, Mobile, and PC** from one TypeScript codebase, in **Arabic (RTL, 1940s Egyptian dialect)** and **English** from day one.

### Non-Negotiable Design Laws

1. **Cinematic Cairo, Not a Historical Museum:** We are recreating the warm, beautified, romantic, lightly comedic spirit of 1940s–1950s Egyptian black-and-white cinema. Never break this atmosphere with modern slang, anachronistic tech, or heavy historical lectures. Era lock: **1947 Royal-era Egypt**.
2. **Color Master, Monochrome Default:** All textures, materials, lighting, props, and 2D art are authored in **full color**. Monochrome is applied via a curated post-processing presentation layer (custom luminance/contrast LUT + subtle film grain, never naive `saturation = 0`). Players can toggle **Full Color Mode** at any time without reloading assets.
3. **Dual Telephoto Camera (`FOV 22°–28°`):**
   - **Street / Exterior:** 2.5D Side-Scroller with 5 visual depth layers and limited playable depth (no continuous south-facing open-world roads). Side alleys use clean scene/camera transitions.
   - **Apartment / Interior:** Front-Facing 3/4 Room perspective showing the floor clearly for real furniture placement and room customization.
   - **Building Staircase:** May use a sectional Dollhouse view to showcase neighbors and vertical life.
4. **2D Characters in a 3D World + 2D Animated Dialogue Avatars:** In-world characters are 2D (unified style, grounded with cast/contact shadows and scene lighting, or intentionally styled as living vintage cutouts — no clashing 3D Mixamo humanoids). Conversations transition into framed cinematic compositions featuring animated 2D portraits (expression, blink, breath, pose changes).
5. **Simulation Decides Truth; Ink Authors Meaning; AI Realizes Wording:**
   - Canonical game state (time, money, job, apartment items, locations, relationships, belief ledger, event ledger) lives strictly in pure TypeScript simulation modules.
   - Major authored scenes live in plain-text **Ink** (`story/{en,ar}/*.ink`).
   - Conditional moments and everyday banter live in schema-validated **JSON Storylets** and **Utility-Scored Local Pools**.
   - **No GUI-heavy or opaque dialogue formats** (no Dialogic-style locked formats). Every dialogue file must be plain text / JSON / Ink so AI agents can read, edit, and validate it directly.
   - **Offline-First + Optional BYOK:** The game must be 100% playable offline with rich, non-repetitive local pools. When online with user-supplied **BYOK**, the LLM only rewrites/realizes an approved semantic intent under strict **Zod validation**, **1947 era lock**, and **instant local fallback** on error or latency.
6. **Bilingual EN + AR (RTL) Parity from Day One:** Every UI component, newspaper page, dialogue entry, and Ink scene must support both English (`ltr`) and Arabic (`rtl`) cleanly. Arabic dialogue uses natural, warm 1940s Egyptian Arabic — never stiff translated MSA or 2020s internet slang.
7. **Strict React / Babylon.js Separation:**
   - **Babylon.js** owns the 3D render loop, cameras, lighting, shaders, post-processing, 2D-in-3D sprites, and spatial interaction raycasts.
   - **React** owns HUD, newspaper, job desk UI, dialogue overlays, 2D portrait rendering, inventory/shop menus, and settings.
   - Never drive per-frame 3D updates through React state. Communicate across a clean typed Event Bus / Store boundary (`Zustand`) using discrete state transitions only.

### Systems & Spatial Integrity Laws (Lessons Applied)

8. **Place-Gated Spatial Affordances (No Magic HUD Teleports):** Every gameplay action must be performed from its proper diegetic place in the world (e.g., commute/work from the Tram 47 stop, buy furniture at Zamalek Furnishings on the street, read the newspaper at the newsstand or apartment table, rest/sleep at the apartment bed, enter/exit through doors). Keep the top HUD strictly for status and system controls (Saves, Monochrome/Color, Language, and Room Arrange inside the apartment).
9. **Proximity & Channel Gating:** Conversations and world interactions require either physical proximity (`in_person` within the target's `interactionRadius` in the same location) or an explicitly supported remote channel (such as `phone` once telephones are introduced). Tapping a distant landmark walks the player into range first and triggers interaction only on arrival.
10. **Strict Session Input Lock:** Whenever a conversation (`activeDialogue`) or modal session (`newspaperOpen`, `officeOpen`, `shopOpen`, `savesOpen`) is active, all world movement (keyboard, pointer tap, and mobile pad) and unrelated world interactions are strictly locked via `isWorldInputLocked(...)` until the player closes/finishes the session.
11. **Single Writer, Store Truth / Derive Semantics, No Legacy Facades:**
    - Keep one canonical pure-TypeScript owner per domain (`src/sim/clock.ts`, `src/sim/economy.ts`, `src/sim/office.ts`, `src/sim/interactions.ts`) — never build inheritance chains, duplicate state stores, or legacy facade wrappers.
    - Store canonical truth (coordinates, items, flags) and derive presentation/interaction semantics deterministically (e.g., deriving the apartment newspaper's interaction position from the `radio_table` furniture coordinates rather than duplicating stale booleans or coordinates).
    - Separate **WHERE** (spatial containment/position), **WHAT/WHY** (simulation affordance & state), and **HOW IT IS SHOWN** (Babylon/React presentation). Renderers and UI must never bypass simulation guards.
12. **Composition over Inheritance & Unified Property/Tenancy (D-12):** Prefer composed entities and capability modules codebase-wide over inheritance hierarchies. Residences, shopfronts, and mixed-use buildings share one composed `PropertyUnit` + capabilities (`residential`, `commercial`, `sublet`) + `PropertyPortfolioState` engine (`src/sim/propertyMarket.ts`) driven by `content/properties/cairo_properties.json` (15+ units across Cairo districts, multi-unit ownership/leasing, and subletting for weekly passive income; never hardcode a sacred home ID).
13. **Symmetric Knowledge Fog-of-War & Diegetic Wayfinding (D-13):** Player and NPCs share a symmetric `KnowledgeLedger`—names, jobs, residences, and facts remain hidden behind observable descriptors until learned through an event. Locations progress epistemically (`heard_clue -> knows_transit -> knows_local_direction -> visited`) with zero free fast-travel buttons.
14. **3-Tier Composed Cast (D-14):** Core NPCs (full `LifeMatrix`), Secondary NPCs (district anchors with local knowledge), and Generated Background NPCs (modular paper-doll passersby with home/work district familiarity who honestly answer "I don't know" outside their area).
15. **Slow-Burn Social Progression & Zero Hand-Holding UI (D-15):** Gate warmth and topic depth behind `SocialTier` (`stranger -> recognized -> acquaintance -> neighbor_or_colleague -> confidant`) with daily impression caps and 1947 polite distance. Strip all directive UI hints (`hud-hint`) and unlearned spoilers.
16. **Non-Player-Centric Living World & Disposable Pre-Release Saves (D-16):** NPCs pursue independent daily plans, obligations, and off-screen NPC-to-NPC events (`LifeMatrix`) regardless of player interaction, with no sacred cast. Before an explicit save-compatibility freeze, historical dev saves are disposable—bump `SAVE_SCHEMA_VERSION` cleanly rather than writing migration shims.
17. **Data-Driven Rules, Modifiers, Triggers & 1947 Character Creation / Ranks (D-17):** Credentials, core attributes, traits/flaws, 1947 civil service grades (`grade_9`..`undersecretary`), royal/social titles (`effendi`, `bey_2nd`, `bey_1st`, `pasha`), and Paper-Doll appearance unlocks live strictly in Zod-validated `RulePack` JSON (`content/rules/cairo_1947_rules.json`) and evaluate through the unified `src/sim/rules/` Modifier Pipeline and Trigger Engine—never hardcoded `if/else` chains—with `mergeRulePacks` supporting future expansions and mods out of the box.

## 2. Canonical Documentation Routing

Read the relevant design doc before modifying any system:
- Gameplay, time slots, jobs, apartment, romance → `docs/01-GAME-DESIGN.md`
- Camera, lighting, 2D-in-3D, monochrome LUT, textures, audio → `docs/02-ART-AND-CAMERA.md`
- CNE, Ink, JSON storylets, utility pool, BYOK governance → `docs/03-DIALOGUE-AND-NARRATIVE.md`
- Engine boundaries, packaging, Spike 01 scope → `docs/04-TECHNICAL-ARCHITECTURE-AND-SPIKE-01.md`

## 3. Repository Structure (Target)

```text
tram-47/
├── docs/                  # Canonical design & architecture specs
├── content/               # Plain-text & JSON content (AI-editable)
│   ├── i18n/              # en.json, ar.json UI strings
│   ├── dialogue/          # Utility pools & storylets (JSON)
│   ├── characters/        # Character profiles, schedules, voice bibles
│   ├── jobs/              # Newspaper listings, desk tasks, wages
│   └── items/             # Apartment furniture & decor definitions
├── story/                 # Authored Ink scripts
│   ├── en/
│   └── ar/
├── src/
│   ├── sim/               # Pure TypeScript simulation (clock, economy, interactions, CNE, beliefs)
│   ├── narrative/         # Ink runtime, storylet director, utility pool, BYOK adapter
│   ├── world/             # Babylon.js scenes, cameras, LUT post-process, 2D sprites
│   ├── ui/                # React HUD, RTL-aware dialogue, newspaper, desk view
│   └── store/             # Zustand bridge & Dexie persistence
└── tests/                 # Unit & narrative invariant tests (Vitest)
```

## 4. Working Rules

- Keep every milestone vertical and playable: prove feel, camera, lighting, and loop before scaling content volume.
- Validate all authored JSON content and all BYOK LLM outputs with **Zod**.
- Keep builds clean (`tsc --noEmit`, `vite build`, unit tests) and ensure zero broken RTL layouts.
- Never hardcode character names, room IDs, or story branches into core simulation engines; drive them from `content/` and canonical definitions.
