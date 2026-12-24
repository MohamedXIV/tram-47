# Tram 47 — 2.5D Art & Animation Pipeline (Decisions D-11 / D-12)

> **Status Note (Phase 8 — Updated 2026-12-24):**
> - **Environment, Objects & Overall Look-and-Feel — Primary Candidate #1:** **Hand-Cut Paper Collage & Shadowbox Diorama** (inspired by `Tram47_Concept_DirC_Paper_Collage_Diorama.jpg`, produced via `Blender + Gen AI + Krita/Aseprite`).
> - **Characters Visual Style:** **OPEN / DEFERRED** — intentionally paused while we validate Environment, Modular Kits, and World Look-and-Feel first.
> - **Core Rendering Facades:** Locked in `docs/05-PHASE8-ARCHITECTURE-AND-CHARACTER-SYSTEM.md` (`ActorRigSpec`, `CharacterRenderer`, `PortraitRenderer`).

## 1. Environment & World Look-and-Feel (Primary Candidate #1: Hand-Cut Paper Diorama)

### Core Philosophy
Under Tram 47's telephoto camera (`FOV 22°–28°`), the world reads as a handcrafted miniature 1947 Cairo shadowbox diorama made from layered matte cardstock, torn vintage newsprint accents, and extruded cardboard architectural pieces:
- **Real Cardboard Thickness (`Solidify + Bevel`):** Every architectural facade panel, shutter, awning, crate, and silhouette plane has physical thickness (`20–40 mm`) and micro-beveled edges so real-time directional lights catch crisp paper rims and cast genuine soft drop shadows onto layers behind them.
- **Shared Matte Paper PBR Master (`Color Master → Monochrome Cinema LUT`):**
  - `*_albedo.png` — Flat, evenly lit dyed cardstock / limestone / newsprint tones (authored in full color so Monochrome Cinema LUT works live without re-authoring).
  - `*_normal.png` — Tileable fibrous paper-grain & pressed-cardboard tangent-space normal map (vital for tactile depth in both Color and B&W).
  - `*_orm.png` — Packed `R = Baked AO`, `G = High Roughness (0.85–0.96)`, `B = Metallic (0.0 for paper/wood, 0.4–0.7 for wrought iron)`.
  - `*_emissive.png` — Warm interior window glow, streetlamp glass, café lanterns, and tram headlamps (`0.0` morning → `1.2` night).

Implementation base: `src/world/pbrShellMaterial.ts` (`createPaintedShellPBRMaterial`).

---

## 2. Modular Environment Kit Standard (Snap-Together Rules)

All environment and prop kits follow a strict metric grid so facades, corners, shops, balconies, and street furniture snap cleanly with zero seams or Z-fighting:

| Dimension / Rule | Standard Value | Purpose |
| :--- | :--- | :--- |
| **Horizontal Module Grid (`X`)** | `2.0 m` (half-bay) / `4.0 m` (full bay) | Facade walls, shopfronts, and balconies snap cleanly side-by-side. |
| **Vertical Floor Height (`Y`)** | Ground Floor: `3.6 m` · Upper Floors: `3.2 m` · Cornice/Parapet: `0.6 m` | Multi-story Cairo buildings stack cleanly at any height. |
| **Cardboard Thickness (`Solidify`)** | Walls: `0.06 m` · Trim/Frames/Shutters: `0.025 m` · Skyline Cards: `0.015 m` | Visible tactile paper edges under telephoto lighting. |
| **Z-Layer Depth Offsets (`Z`)** | `0.00` Base Wall → `+0.04` Plaster/Newsprint Patch → `+0.08` Window Frame → `+0.13` Shutters/Doors → `+0.18` Balconies/Awnings | Guarantees zero Z-fighting and real stepped drop shadows between layers. |
| **Pivot Convention** | Bottom-center (`X=0, Y=0, Z=0` at wall face) for wall modules; bottom-center for floor props | Enables 1-click snapping in Blender, Babylon.js, and Creation Studio. |

### Modular Kit V1 — "1947 Downtown Cairo Street & Shopfront Kit"
1. **Structural Wall Bays (4m & 2m):** Ground-floor shopfront bay, ground-floor doorway bay, upper-floor single-window bay, upper-floor double-arch bay, corner quoin pillar, parapet/cornice trim.
2. **Snap-On Architectural Details:** Arched window frame, louvered green/teal wooden shutters (open/closed variants), wrought-iron balcony cutout, folded striped fabric awning, wooden double entrance door.
3. **Street Furniture & Props:** Vintage Cairo iron streetlamp, wooden produce/goods crates, hanging brass café lantern, café bistro table & chairs, scattered torn newspaper scraps, cobblestone sidewalk curb modules.
4. **Layered Background Skyline Cards:** Flat cardboard Cairo minarets, domes, palm trees, utility poles, and paper clouds placed at stepped Z-depths (`Z = -6m, -10m, -14m`).

---

## 3. Production Toolchain (`Blender + Gen AI + Krita/Aseprite`)
1. **Gen AI + Krita:** Generate & clean 5–6 seamless tileable cardstock/plaster/newsprint textures + shared paper-fiber normal/roughness maps + flat wrought-iron/skyline cutout masks.
2. **Blender:** Model the ultra-low-poly Modular Kit V1 pieces on the exact `2m / 4m` grid with `Solidify + Bevel`, bake subtle contact AO into ORM, and export lightweight `.glb` modules.
3. **Babylon.js 7:** Load `.glb` modules with shared Paper PBR materials, soft directional shadows (`BlurExponential` / `PCF`), warm-day to lantern-night lighting rigs, and Monochrome Cinema LUT toggle.

---

## 4. Character Animation & Physics (Deferred Visual Style — Locked Architecture)
- **Visual Style:** Deferred pending user notes after Environment Modular Kit V1 validation.
- **In-World Facade (`CharacterRenderer`):** Unified `ActorRigSpec` supporting Modular Paper-Doll Spritesheets and/or `UXCentury/open-bone` (MIT).
- **Dialogue Portraits (`PortraitRenderer`):** `RevStudio/Rev2D` (MIT, `*.r2d.json`, single-illustration avatar) as primary candidate; Inochi2D/Live2D kept as reference alternatives.
- **Secondary Motion & Physics:** `SpringBone2D` (`src/world/springBone.ts`) for cloth/tassel/hair sway; **Babylon.js built-in Havok** if rigid-body physics is ever required.
