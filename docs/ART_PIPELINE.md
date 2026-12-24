# Tram 47 — 2.5D Art & Animation Pipeline (Decisions D-11 / D-12)

> **Status Note (Phase 8):** Core rendering architecture (`ActorRigSpec` + decoupled `CharacterRenderer` & `PortraitRenderer`) is locked in `docs/05-PHASE8-ARCHITECTURE-AND-CHARACTER-SYSTEM.md`. Final **Art Style** and **Character Authoring Workflow** remain **OPEN** during active concept-art and prototype testing.

## Core Philosophy: 80% 2D Art + Low-Poly 3D Architectural Shell
Under Tram 47's telephoto camera (`FOV 22°–28°`), visual beauty comes from **hand-painted 2D textures & PBR maps** rather than high polygon counts:
- **Low-Poly 3D Shells** (buildings, sidewalks, apartment walls/floors, tram body) exist to catch real 3D lighting, cast shadows, and deliver smooth parallax.
- **2D Alpha-Cutout Cards** (trees, wrought-iron balconies, lamp posts, café chairs, characters, distant skyline) use lit PBR materials with normal maps so they respond naturally to 1947 Cairo streetlamps and time-of-day shifts.

## PBR Texture Map Conventions
All assets are authored in **full color ("Color Master")** so the live Monochrome Cinema LUT / Full Color toggle works without re-authoring:
- `*_albedo.png` — Flat, evenly lit base color (no baked harsh shadows).
- `*_normal.png` — Tangent-space normal map (vital for rim highlights and depth in Monochrome B&W). Recommended 2D tool: **Laigter** (free/open-source).
- `*_orm.png` — Packed channel map (`R = AO`, `G = Roughness`, `B = Metallic`) to minimize Web/Mobile GPU texture fetches.
- `*_emissive.png` — Windows, café lanterns, and tram headlamps only; scaled smoothly from `0.0` (morning) to `1.2` (night).
- **Height / Parallax:** Optional and reserved for hero surfaces (cobblestone/limestone); standard Normal + ORM covers 90% of assets at much lower mobile GPU cost.

Implementation: `src/world/pbrShellMaterial.ts` (`createPaintedShellPBRMaterial`).

## Character Animation Methods (Behind Unified `ActorRigSpec`)

### Track A (In-World 2.5D Characters — `CharacterRenderer`)
1. **Hybrid Modular Paper-Doll Spritesheets (Primary Baseline):**
   - **Layer 1 (`z = 0.00`):** Swappable **Body / Outfit spritesheet** with color-mask tinting (`idle` / `walk` / `talk` rows).
   - **Layer 2 (`z = -0.01`):** Swappable **Head & Hair sprites** tracked to per-frame `neckAnchors: [{ dx, dy }]`.
   - **Layer 3 (`z = -0.02`):** Swappable **Hat / Scarf / Prop** (tarboosh, headscarf, glasses) with `SpringBone2D` sway.
2. **`UXCentury/open-bone` (MIT — Open Experimentation):**
   - Spine/Rive-class open-source 2D skeletal runtime with `skins`, `two-colour tint`, physics constraints, state machines, **video-to-skeleton tracking**, and spritesheet export.
   - Candidate both as an **offline authoring/baking pipeline** for Track A spritesheets and as an optional live Canvas-texture backend.

### Track B (Close-Up Dialogue Portraits — `PortraitRenderer`)
1. **`RevStudio/Rev2D` (MIT — Primary Candidate):**
   - Single-file `*.r2d.json` rig with warp deformers, physics, `lipsync`, React + WebGL2 editor, and **"Avatar from one illustration"** (turning a single 1947 portrait into a blinking, breathing, head-turning living bust).
2. **Inochi2D / Live2D (Reference Alternatives):**
   - Kept behind the `PortraitRenderer` boundary; `Rev2D` currently avoids both Live2D's free-tier caps/proprietary license and Inochi2D's early Web/WASM runtime maturity.

## Secondary Animation & Physics Layer
- **Spring Bones (`src/world/springBone.ts` — Active):** Pure TypeScript 2D damped-harmonic `SpringBone2D` and `SpringChain2D`. Zero dependencies, deterministic, sub-millisecond cost — drives tarboosh tassels, scarves, hair follow-through, and hanging café lamps.
- **Rigid-Body Physics (Built-In Option):** Use **Babylon.js built-in Havok** if true rigid-body collisions or physical prop interactions are needed, avoiding external WASM physics dependencies like Rapier2D.

## Open Art Style Candidates (Under Active Concept Art Review)
1. **Vintage 1940s Gouache & Paper-Grain Cutout**
2. **Classic Ligne Claire / Cairo Editorial Ink**
3. **Atmospheric Noir Ink & Watercolor Wash**
4. **Modern Stylized Hand-Painted 2.5D Diorama**
