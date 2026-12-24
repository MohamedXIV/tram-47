# Tram 47 — 2.5D Art, Environment & Character Pipeline (Locked Phase 8 Standard)

> **Status (Locked 2026-12-24):**
> - **Environment & Objects:** **3D Modular Diorama (`Blender 3D` → `.glb` in Babylon.js)** as primary path, accented selectively with **2D cutout details & Trim Sheets/Textures** where they add craft cleanly.
> - **Characters (Scale & Style):** **Golden-Age 1947 Cairo Cinema Beautification** (`1.65m–1.78m` real-world architectural scale, sleek `6-head` proportions, refined attractive features, delicate ink + warm painterly cel-shading — zero caricature, zero bobblehead).
> - **Core Rendering Facades:** Unified `ActorRigSpec` (Player + NPCs) behind `CharacterRenderer` & `PortraitRenderer` (`docs/05-PHASE8-ARCHITECTURE-AND-CHARACTER-SYSTEM.md`).

## 1. Environment & World Look-and-Feel (`3D Modular Diorama + 2D Accents`)
Under Tram 47's telephoto camera (`FOV 22°–28°`), 1947 Downtown Cairo is built from snap-together low-poly 3D Blender modules with tactile matte PBR materials (Color Master → live Monochrome Cinema LUT) and real directional/lantern shadows:
- **Primary Geometry (`Blender 3D` → `.glb`):** Modular architectural bays, arched doors, louvered shutters, awnings, streetlamps, crates, and sidewalks on a strict metric snap grid (`content/world/modular_kit_v1.json`).
- **Selective 2D Accents & Trim Sheets:** Used pragmatically for intricate flat details (wrought-iron balcony scrollwork, signage, distant skyline minarets/palms, interior shelf dressing) via transparent-margin texture atlases.
- **PBR Texture Master:** `*_albedo.png` (full color), `*_normal.png` (tactile surface/paper grain), `*_orm.png` (`R=AO, G=Roughness 0.85–0.95, B=Metallic`), `*_emissive.png` (windows, streetlamps, café lanterns, tram headlamps).

### Modular Environment Grid Standard
- **Horizontal Module Grid (`X`):** `2.0 m` (half-bay) / `4.0 m` (full bay)
- **Vertical Floor Height (`Y`):** Ground Floor `3.6 m` · Doorways `2.05 m` · Upper Floors `3.2 m` · Parapet `0.6 m`
- **Pivot Convention:** Bottom-Center (`X=0, Y=0, Z=0`) for 1-click snapping in Blender, Babylon.js, and Creation Studio.

---

## 2. Character Visual Standard & Unified API (`ActorRigSpec`)

### Locked Character Visual Rules
1. **Strict Architectural World Scale:** Adult characters stand **`1.65m–1.78m`** tall (noticeably shorter than `2.05m` doorways and roughly half the `3.6m` ground-floor height).
2. **Golden-Age Cairo Cinema Beautification:** Attractive, handsome/elegant stylized designs (`~6-head` full-body proportions, expressive eyes, refined facial structure, crisp 1947 tailoring, clean hair/hat/collar separation) inspired by 1940s Egyptian cinema glamour (`Tram47_CharTest3_Rev2D_Dialogue_Portraits.jpg` & `Tram47_CharTest1_WorldScale_In_3DStreet.jpg`). Caricature and oversized bobblehead proportions are permanently retired.

### Rendering Architecture (Shared by Player & All NPCs)
- **Single Source of Truth (`ActorRigSpec`):** Modular slots (`head`, `hair`, `facialHair`, `hat`, `outfitTop`, `outfitBottom`/`fullSuit`, `eyewear`, `handProp`) + dynamic color-mask tinting + `SpringBone2D` anchors + portrait binding.
- **In-World 2.5D (`CharacterRenderer`):** Modular layered character spritesheets (with optional `UXCentury/open-bone` MIT workflow for skins, two-colour tint, and video-to-skeleton animation).
- **Close-Up Dialogue Portraits (`PortraitRenderer`):** `RevStudio/Rev2D` (MIT, `*.r2d.json`, single-illustration avatar with blinking, breathing, head turn, hair/tassel physics, and lip-sync).
- **Secondary Motion & Physics:** Pure TS `SpringBone2D` (`src/world/springBone.ts`) for tarboosh tassels, scarves, and hair; **Babylon.js built-in Havok** if rigid-body physics is ever required.
