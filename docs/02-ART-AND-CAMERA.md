# 02 — Art Direction, Camera & Soundscape (Tram 47)

## 1. Visual Identity: Cinematic Monochrome Over a Full-Color World

We build the entire 3D world and all 2D art in **Full Color (Color Master)**, and render the default experience through a curated **Monochrome Cinema Presentation Layer**.

### Why Color Master → Monochrome LUT?
- **Zero Duplicate Assets:** Toggling between **Monochrome (Default)** and **Full Color (Optional)** is a single post-processing switch with no scene reload.
- **True Cinema Contrast:** Never use a flat `saturation = 0` filter. Our post-process pipeline uses:
  - Custom luminance channel weighting (preserving skin tones, warm lamplight, and architectural stonework separation).
  - Controlled S-curve contrast and subtle highlight bloom (emulating classic silver-halide film stocks).
  - Very light, toggleable film grain and gentle lens vignette (clean cinema aesthetic — no distracting scratches or broken-projector artifacts).
- **Value-First Color Authoring:** When authoring textures and outfits in color, always verify grayscale luminance contrast so adjacent materials (e.g., a character's coat against a building wall) remain clearly separated in Monochrome Mode.

---

## 2. Dual-Camera Blueprint (Telephoto Perspective)

Both exterior and interior cameras use **Telephoto Perspective (`FOV 22°–28°`)** pulled back from the scene:
- Eliminates wide-angle edge distortion (dramatically reducing the 2D-in-3D "sticker" look).
- Preserves genuine 3D parallax, depth of field, and vintage cinema lens compression (similar to a 50mm–85mm film lens).

### A. Exterior Street Camera — 2.5D Side-Scroller (Five-Layer Street)
The player moves primarily horizontally along the sidewalk with limited Z-depth (stepping toward shopfronts or the tram curb). Side alleys act as clean **portal transitions** to new street compositions rather than south-facing roads that force heavy foreground occlusion.

1. **Layer 1 — Near Foreground (Optional):** Silhouetted streetlamps, awning edges, railings, or tree branches passing gently in parallax.
2. **Layer 2 — Playable Sidewalk (High Detail):** Player movement plane, interactive shopfronts, building entrances, NPCs, café tables.
3. **Layer 3 — Road & Tram (Medium Detail):** Cobblestones, tram tracks, passing tram cars, distant pedestrians.
4. **Layer 4 — Far-Side Buildings (Low Detail + Atmospheric Depth):** True 3D architectural silhouettes with windows, balconies, warm lit curtains, and softer contrast/haze.
5. **Layer 5 — Cairo Backdrop (Very Low Detail):** Distant rooftops, domes, minarets, and sky gradient.

### B. Interior Camera — Front-Facing 3/4 Room
When entering the **Apartment** (or later, the player's **Shop**), the camera smoothly adopts an elevated **Front-Facing 3/4 Perspective** (back wall + side walls visible, front wall hidden):
- Exposes the full room floor so players can freely place rugs, armchairs, desks, radios, and tables in 2D floor space (grid/snap placement).
- Preserves the cinematic stage-set composition of classic Egyptian interiors without forcing a 45° isometric diamond grid.

### C. Dialogue Framing
Entering a conversation subtly shifts/zooms the camera to frame the location while presenting **2D Animated Avatars** in a dedicated cinematic composition (never looking like an accidental floating sticker).

---

## 3. Characters: Unified 2D-in-3D Presentation

To guarantee fast production and total visual harmony across Web, Mobile, and PC, **in-world characters are 2D**, paired with **higher-detail 2D Animated Portraits** during dialogue.

### Solving the "Sticker Effect"
We combine two complementary techniques (tested directly in Spike 01):
1. **Grounded Integration:**
   - Every 2D character casts a soft **contact/blob shadow** directly under their feet plus directional scene shadows where appropriate.
   - Characters use a **lit shader** (receiving ambient + nearby warm streetlamp/window lighting) rather than flat unlit sprites.
   - The shared Monochrome LUT + subtle film grain naturally welds 2D characters into the 3D environment.
2. **Optional Intentional Stylization ("Living Vintage Cutout"):**
   - If the 2D-in-3D plane contrast remains noticeable, we lean into it intentionally as a cohesive aesthetic — inspired by living 1940s magazine cutouts / shadowbox cinema dioramas — rather than fighting it.

### Dialogue Avatars
- Primary cast and romance characters use layered/animated 2D portraits (blinking, breathing, eye/head motion, expression swaps, optional lip-sync) decoupled behind an `AvatarRenderer` interface (`CharacterData → AnimationState → AvatarRenderer`).
- Secondary NPCs use multi-expression 2D portraits; background passersby require no dialogue portrait.

---

## 4. Modular 3D Architecture & AI-Assisted Texture Pipeline

- **Modular Geometry:** Reusable building facades, balconies, shutters, doors, and cornices built as lightweight GLB modules. Windows and balconies have real 3D recess/depth so shadows catch naturally in black-and-white.
- **AI-Assisted Surfaces:** AI may assist with tileable stone/plaster textures, trim sheets, and visual references — always human-curated for consistent value and scale.
- **Clean Signage:** Arabic and English shop signs, cinema posters, and newspaper headlines are authored separately as crisp vector/canvas decals (never baked as garbled AI text).

---

## 5. Soundscape Pillars

Audio carries half the nostalgia, especially in monochrome:
- **Street:** Distant tram bell, footsteps on stone, newspaper boy calls, muted radio music drifting from a café.
- **Building & Apartment:** Wooden staircase creaks, ceiling fan hum, tea spoon clinking in a glass, warm vintage radio broadcasts.
- **Office Desk:** Typewriter clicks, rubber stamp thuds, shuffling paper dossiers.
