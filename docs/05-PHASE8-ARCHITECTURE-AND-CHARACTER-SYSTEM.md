# Tram 47 — Phase 8 Architecture: Clean-Slate Data-Driven Reboot & Unified Character System

**Status:** Architectural Decisions Locked (T-32 → T-35 & Unified Character API) | **Art Style & Visual Pipeline: OPEN (Active Concept Art & Pipeline Experimentation)**  
**Baseline Commit:** `537ef2b9962b9a8b89ce57953ab0e51f5145693f` (Phase 7 Complete — 35/35, CI Run #67 Green)  
**Date:** 2026-12-24

---

## 1. Core Architectural Pillars (Phase 8 Reboot)

### T-32 — Full Purge of Legacy Cast & Hardcoded Dialogue
- Permanently delete all 5 legacy NPCs (`amm_hassan`, `madame_amina`, `nadia`, `moallem_abdo`, `umm_ibrahim`) and all legacy hardcoded dialogue pools (`content/dialogue/pools/*.json`, `content/dialogue/storylets/neighborhood_storylets.json`, and legacy `story/*/*.ink` scenes).
- The offline **Composable Dialogue Engine + Rumor Network + Slow-Burn Crush** becomes the sole dialogue layer, driven 100% by data registries and Creation Studio schemas.

### T-33 — Zero Magic Buttons (Diegetic Walk-In Venues)
- Remove all shortcut/magic Wardrobe, Tailor, and Barber buttons from `Hud.tsx` and `RankSheetModal.tsx`.
- Buying outfits, accessories, or haircuts happens **only** by physically walking to a shop/salon doorway in the street and entering a dedicated venue interior.
- **Venue Evolution Path:** Each venue is backed by a `LocationDefinition` so Phase 8 launches cleanly with an atmospheric 1947 Cairo interior backdrop + standing vendor/barber NPC + physical exit trigger, and upgrades seamlessly to fully walkable 3D/2.5D rooms with multiple staff later without rewriting simulation logic.
- **Venue-Exclusive Catalogs:** Specific suits, hats, and haircuts are restricted to specific tailors, haberdashers, and salons across Cairo.

### T-34 — Strict Spatial Proximity & Walk-Up Initiation
- No talking, rumor inquiries, or shopping is permitted outside an NPC's spatial proximity trigger radius (except via physical telephone calls).
- Proactive NPCs who wish to greet, warn, or gossip with the player must physically walk into proximity before initiating conversation.
- If either the player or the NPC leaves the active proximity radius, any open in-person dialogue or interaction prompt closes immediately.

### T-35 — Creation Studio ("Bethesda Creation Engine Lite")
- Visual in-app studio accessible from the Main Menu for full data-driven CRUD, live hot-apply, and JSON import/export of:
  - Characters (Player presets & NPCs using the unified `ActorRigSpec`)
  - Venues, Shops & Exclusive Catalogs
  - Locations & Physical Portals/Doors
  - Composable Dialogue Clauses & Rumor Seeds

---

## 2. Unified Character API & Modular System (Player + NPCs)

Both the **Player** and every **NPC** share one identical data contract (`ActorRigSpec`) and rendering architecture, ensuring anything authored in Creation Studio or purchased at a tailor/barber works identically across the entire cast.

### Data Contract (`ActorRigSpec` — Single Source of Truth)
- **Identity & Anatomy:** `actorId`, body frame/height, skin tone palette, base walk/idle/talk rig reference.
- **Modular Appearance Slots:** `head`, `hair`, `facialHair`, `hat` (e.g., tarboosh + tassel), `outfitTop`, `outfitBottom` / `fullSuit`, `eyewear`, `handProp` (newspaper, cane, teacup).
- **Dynamic Tinting:** Primary + secondary fabric/accent tint channels (compatible with color-mask shaders and OpenBone two-colour tint).
- **Secondary Motion Anchors:** Declarative `SpringBone2D` chains (tarboosh tassel, hair strands, scarf tails, coat hem, head follow-through).
- **Portrait Binding:** Optional close-up portrait rig reference (`*.r2d.json` or layered 2D portrait asset) for dialogue overlays.

### Decoupled Renderer Facades (Anti-Lock-In Architecture)
To protect Tram 47 from upstream library churn while letting us experiment freely with visual pipelines, game simulation and Creation Studio never couple directly to a third-party animation runtime:
1. **`CharacterRenderer` (In-World 2.5D):** Renders modular characters onto Babylon.js world planes/billboards.
2. **`PortraitRenderer` (Close-Up Dialogue):** Renders animated breathing/blinking/talking portraits in the dialogue UI.

### Physics Strategy
- **Secondary Cloth / Hair / Tassel Motion:** Pure TypeScript `SpringBone2D` / `SpringChain2D` (`src/world/springBone.ts`) — deterministic, zero-dependency, sub-millisecond cost.
- **Rigid-Body Physics (When Needed):** Use **Babylon.js built-in Havok** rather than adding Rapier2D or external WASM physics bundles.

---

## 3. Open-Source Rigging Evaluation (Locked Findings)

| Repository | License & Stack | Best Fit for Tram 47 | Caveats |
| :--- | :--- | :--- | :--- |
| **`RevStudio/Rev2D`** | MIT · TypeScript (`zod` core) · `*.r2d.json` | **Dialogue Portraits (`PortraitRenderer`):** "Avatar from one illustration" turns a single 1947 painting into a blinking, breathing, head-turning, lip-synced avatar with warp deformers + physics + React/WebGL2 editor. | Early release (`v0.1.0`); optimized for busts/portraits rather than full-body 2.5D modular walk cycles. |
| **`UXCentury/open-bone`** | MIT · TypeScript · Spine + Rive architecture | **Authoring / Spritesheet Baker & Optional Live Rig (`CharacterRenderer`):** Supports `skins`, `two-colour tint`, weighted meshes, physics constraints, state machines, **video-to-skeleton tracking** (solves mechanical motion), and PNG/spritesheet export. | No native Babylon.js adapter (requires offscreen Canvas/WebGL texture bridge if embedded live). |

**Recommended Hybrid Strategy (Option 3 — Facade on Top):**
- Keep `ActorRigSpec` + Creation Studio as our permanent source of truth.
- Target **`Rev2D`** (or its warp-deformer JSON model) behind `PortraitRenderer` for living close-up dialogue portraits.
- Target our **Hybrid Layered Spritesheets + Color Masks + Modular Head/Hair/Hat + `SpringBone2D`** behind `CharacterRenderer` for fast, organic in-world 2.5D characters, with **`OpenBone`** available as an offline video-to-skeleton/spritesheet authoring tool (or future live Canvas-texture backend).

---

## 4. OPEN EXPERIMENTATION: Art Style & Visual Pipeline

The visual style and exact asset-production workflow remain **intentionally open** until we review and test concept art samples across both **Full Color** and **Monochrome Cinema LUT** modes.

### Candidate Art Styles (Initial 4 Concept Art Tests)
1. **Style 1 — Vintage 1940s Gouache & Paper-Grain Cutout:** Golden-Age Egyptian cinema poster warmth, visible brushwork, storybook diorama charm.
2. **Style 2 — Classic Ligne Claire / Cairo Editorial Ink:** Crisp dark-ink outlines, flat cel-shading, ultra-clean color separation (easiest for modular spritesheets & dynamic color masks).
3. **Style 3 — Atmospheric Noir Ink & Watercolor Wash:** Dramatic tonal contrast and impasto/watercolor grit (strongest for Monochrome Cinema LUT & Rev2D dramatic portraits).
4. **Style 4 — Modern Stylized Hand-Painted 2.5D Diorama:** Soft sculpted painterly shading without heavy black outlines, balanced for both world sprites and Live2D/Rev2D portraits.

### Open Pipeline Questions to Test Next
- Which style reads best at Babylon.js telephoto camera scale (`FOV 22°–28°`) **and** in close-up dialogue portraits?
- Do we use **one unified style** for world + portraits, or pair a cleaner style in-world (e.g., Style 2 or 4) with a richer painterly portrait style (e.g., Style 1 or 3)?
- For in-world walk cycles: test **AI/video-assisted layered spritesheets** vs. **OpenBone video-to-skeleton → spritesheet export** on one prototype Effendi character before committing to full cast production.
