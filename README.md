# Tram 47 (`ترام ٤٧`)

A cozy, romantic, lightly comedic **2.5D lite life-sim** set in a beautified, film-inspired **1947 Royal-era Cairo**.

## Highlights
- **Monochrome Cinema LUT + Live Full Color Toggle:** Authored in full color ("Color Master") with an authentic 1947 Egyptian silver-screen Monochrome post-process active by default.
- **Bilingual Arabic RTL (1940s Egyptian Dialect) & English LTR:** Instant live language switch across HUD, newspaper, jobs, real estate, shopfront, and character dialogue.
- **3-Tier Social Mobility (`ResidenceRegistry`):**
  1. **Act 1 — Hara Sha'biya (`الحارة الشعبية`):** Start as a newcomer from the Egyptian countryside in a humble rooftop room with **Moallem Abdo** (`المعلم عبده القهوجي`) and **Umm Ibrahim** (`أم إبراهيم`).
  2. **Act 2 — Effendiya Building (`عمارة حي الأفندية`):** Move up to a classic second-floor flat with **Amm Hassan**, **Madame Amina**, and **Miss Nadia**, plus interior furniture arrangement and **Zamalek Furnishings**.
  3. **Act 3 — Garden City / Zamalek Villa (`فيلا جاردن سيتي / الزمالك`):** Ascend to a limestone villa with a private garden and grand vintage-tile salon.
- **Spatial & Session Integrity Laws:** Every action is strictly gated by physical proximity and location (work from Tram 47 stop, shop at storefronts, talk to neighbors when in range), and world input locks during active conversations or modals.
- **3-Layer Offline Narrative + Optional BYOK LLM Realizer:** Authored Ink scenes (`inkjs`), contextual Storylets with belief/event/relationship ledgers, utility dialogue pools, and an optional client-side BYOK layer (Gemini / OpenAI-compatible) locked to 1947 era vocabulary with instant offline fallback.
- **Rentable Neighborhood Shopfront (`مكتبة وأسطوانات القاهرة`):** Lease your own corner book & gramophone shop on Effendiya Street, restock inventory, and grow reputation & daily revenue.
- **1947 Cairo Procedural Soundscape & Textures:** Zero-dependency Web Audio API ambience (tram bell, paper rustle, door latch, stamp thud, interior fan/radio hum) and procedural Cairo limestone, mashrabiya, cobblestone, and vintage floor tiles.
- **Cross-Platform Ready:** Web PWA (`public/manifest.webmanifest`), Mobile Android/iOS (`capacitor.config.ts`), and Desktop Windows/macOS/Linux (`src-tauri/tauri.conf.json`).

## Tech Stack
- **Rendering:** Babylon.js 7 (3D architectural stage + grounded 2D characters)
- **UI & State:** React 18, TypeScript, Vite, Zustand
- **Persistence & Validation:** Dexie (IndexedDB, 3 manual offline slots) + Zod
- **Narrative:** `inkjs` + Storylet Director + Utility Dialogue Pools + Optional BYOK
- **Testing & CI:** Vitest + GitHub Actions CI (`typecheck` → `test` → `build`)

## Development
```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

## Milestone Status (18/18 — 100% Complete)
- **Phase 0–1 (T-01 – T-06):** Complete
- **Phase 2 Core Loop (T-07 – T-11):** Complete
- **Phase 3 Narrative, Cast & Residences (T-12, T-13, T-14, T-14b):** Complete
- **Phase 4 Audio, Shopfront, Villa & Cross-Platform (T-15, T-16):** Complete
