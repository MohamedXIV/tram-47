# Tram 47 — 2.5D Art & Animation Pipeline (Decision D-11)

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

## Character Animation Methods

### Method A/1 (Active Primary for In-World 2.5D Characters): Modular Paper-Doll Spritesheets
Implemented in `src/world/modularCharacterRig.ts`:
- **Layer 1 (`z = 0.00`):** Swappable **Body / Outfit spritesheet** (e.g., Effendi suit, galabeya, 1947 coat/dress) with shared `idle` / `walk` / `talk` rows.
- **Layer 2 (`z = -0.01`):** Swappable **Head sprite** tracked to per-frame `neckAnchors: [{ dx, dy }]` so new NPCs do not require redrawing walk cycles.
- **Layer 3 (`z = -0.02`):** Swappable **Hat / Scarf / Prop** (tarboosh, headscarf, glasses) with secondary spring sway.

### Method B (Optional Candidate for Close-Up Dialogue Portraits): Inochi2D vs. Live2D
- **Inochi2D:** 100% open-source (BSD-2-Clause, no free-tier caps), ideal philosophy, though Web/WASM runtime (`Inochi2D-rs`) is still maturing for full animation/physics.
- **Live2D Cubism:** Mature TypeScript WebGL SDK and free commercial use for individuals/small enterprises (< ¥10M/year), but the FREE editor enforces strict caps (1 texture atlas max 2048px, 100 ArtMesh, 30 parameters/parts, 9×9 warp grid) and proprietary licensing terms for AI/expandable apps.
- **Strategy:** Keep dialogue portraits behind a clean renderer boundary so either Method A animated 2D portraits or Method B (Inochi2D/Live2D) can be swapped in without touching game simulation.

## Secondary Animation Layer (Composable with Method A or B)
- **Spring Bones (`src/world/springBone.ts` — Active):** Pure TypeScript 2D damped-harmonic `SpringBone2D` and `SpringChain2D`. Zero dependencies, deterministic, sub-millisecond cost — drives tarboosh tassels, scarves, head follow-through, and hanging café lamps.
- **Rapier / Matter.js (Optional Future Add-On):** Reserved strictly for true rigid-body collisions (stacked props, bouncing objects, physics interactions) rather than cloth/hair sway, avoiding unnecessary WASM bundle weight for everyday secondary motion.
