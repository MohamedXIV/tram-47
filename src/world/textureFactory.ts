import { DynamicTexture, Scene } from '@babylonjs/core';

export interface DioramaTextureMeta {
  id: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  category: 'masonry' | 'ground' | 'facade_2d' | 'skyline_2d' | 'interior';
}

export const DIORAMA_TEXTURE_CATALOG: ReadonlyArray<DioramaTextureMeta> = [
  { id: 'cairo_stone', width: 512, height: 512, hasAlpha: false, category: 'masonry' },
  { id: 'warm_plaster', width: 512, height: 512, hasAlpha: false, category: 'masonry' },
  { id: 'cobblestone', width: 512, height: 512, hasAlpha: false, category: 'ground' },
  { id: 'sidewalk_flagstone', width: 512, height: 256, hasAlpha: false, category: 'ground' },
  { id: 'mashrabiya', width: 256, height: 256, hasAlpha: false, category: 'interior' },
  { id: 'vintage_tile', width: 256, height: 256, hasAlpha: false, category: 'interior' },
  { id: 'striped_awning', width: 256, height: 256, hasAlpha: false, category: 'facade_2d' },
  { id: 'shuttered_window', width: 256, height: 384, hasAlpha: true, category: 'facade_2d' },
  { id: 'vintage_poster', width: 256, height: 384, hasAlpha: false, category: 'facade_2d' },
  { id: 'cairo_skyline', width: 1024, height: 384, hasAlpha: true, category: 'skyline_2d' },
];

function paintPaperGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  alpha = 0.055
): void {
  for (let i = 0; i < 420; i++) {
    const x = ((i * 97 + seed * 31) % w);
    const y = ((i * 53 + seed * 17) % h);
    const r = 1 + (i % 3);
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(255, 248, 232, ${alpha})`
        : `rgba(54, 40, 28, ${alpha})`;
    ctx.fillRect(x, y, r, r);
  }
}

/**
 * Curated full-color 1947 Cairo tactile paper-diorama textures authored for the
 * Color Master -> Monochrome Cinema LUT pipeline (zero garbled signage).
 */
export function createCairoStoneTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#cbb696';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const rowH = 512 / rows;
  ctx.strokeStyle = '#8b775d';
  ctx.lineWidth = 2.4;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 48;
    for (let x = -48; x < 512; x += 96) {
      const shade = ((r * 11 + x) % 5) * 4 - 8;
      ctx.fillStyle = `rgb(${208 + shade}, ${188 + shade}, ${156 + shade})`;
      ctx.fillRect(x + offset + 2, y + 2, 92, rowH - 4);

      // Soft top highlight & bottom bevel shadow
      ctx.fillStyle = 'rgba(255, 248, 232, 0.22)';
      ctx.fillRect(x + offset + 2, y + 2, 92, 4);
      ctx.fillStyle = 'rgba(72, 56, 40, 0.14)';
      ctx.fillRect(x + offset + 2, y + rowH - 6, 92, 4);
      ctx.strokeRect(x + offset, y, 96, rowH);
    }
  }

  // Subtle weathered plaster peel patches (paper-diorama charm)
  ctx.fillStyle = 'rgba(154, 128, 98, 0.24)';
  ctx.beginPath();
  ctx.ellipse(122, 184, 34, 20, 0.2, 0, Math.PI * 2);
  ctx.ellipse(390, 346, 42, 24, -0.15, 0, Math.PI * 2);
  ctx.fill();

  paintPaperGrain(ctx, 512, 512, 3, 0.06);
  tex.update();
  return tex;
}

export function createWarmPlasterTexture(
  scene: Scene,
  name: string,
  baseHex = '#dfc8a3'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.7, '#d3b88f');
  grad.addColorStop(1, '#bd9f75');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal cornice moldings
  ctx.fillStyle = 'rgba(255, 248, 230, 0.34)';
  ctx.fillRect(0, 22, 512, 10);
  ctx.fillStyle = 'rgba(88, 66, 44, 0.26)';
  ctx.fillRect(0, 32, 512, 7);

  // Weathered stucco patches revealing warm brick undertone
  ctx.fillStyle = 'rgba(166, 114, 84, 0.24)';
  ctx.beginPath();
  ctx.ellipse(98, 390, 44, 26, 0.12, 0, Math.PI * 2);
  ctx.ellipse(418, 152, 36, 22, -0.2, 0, Math.PI * 2);
  ctx.fill();

  paintPaperGrain(ctx, 512, 512, 7, 0.065);
  tex.update();
  return tex;
}

export function createMashrabiyaTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#7c5334';
  ctx.lineWidth = 5;
  for (let i = -256; i < 512; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // Carved wooden diamond rosettes at intersections
  ctx.fillStyle = '#9c6e46';
  for (let y = 24; y < 240; y += 48) {
    for (let x = 24; x < 240; x += 48) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#996c45';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  tex.update();
  return tex;
}

export function createCobblestoneTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#4e473f';
  ctx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 16; r++) {
    const y = r * 32;
    const off = (r % 2) * 24;
    for (let c = -1; c < 12; c++) {
      const x = c * 48 + off;
      const tone = 102 + ((r * 17 + c * 11) % 30);
      ctx.fillStyle = `rgb(${tone}, ${tone - 6}, ${tone - 14})`;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, 42, 26, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 246, 228, 0.14)';
      ctx.fillRect(x + 7, y + 5, 34, 4);
    }
  }
  paintPaperGrain(ctx, 512, 512, 11, 0.05);
  tex.update();
  return tex;
}

export function createSidewalkFlagstoneTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#9b8e7b';
  ctx.fillRect(0, 0, 512, 256);

  const slabW = 128;
  const slabH = 112;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const shade = ((r * 7 + c * 13) % 5) * 4;
      ctx.fillStyle = `rgb(${194 + shade}, ${180 + shade}, ${156 + shade})`;
      ctx.fillRect(c * slabW + 3, r * slabH + 3, slabW - 6, slabH - 6);
      ctx.fillStyle = 'rgba(255, 249, 236, 0.24)';
      ctx.fillRect(c * slabW + 3, r * slabH + 3, slabW - 6, 5);
    }
  }

  // Carved sidewalk curb edge along bottom
  ctx.fillStyle = '#b4a58d';
  ctx.fillRect(0, 226, 512, 30);
  ctx.strokeStyle = '#6f6454';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 226);
  ctx.lineTo(512, 226);
  ctx.stroke();

  paintPaperGrain(ctx, 512, 256, 13, 0.055);
  tex.update();
  return tex;
}

export function createStripedAwningTexture(
  scene: Scene,
  name: string,
  stripeA = '#8d2a2f',
  stripeB = '#ead39c'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const stripeW = 32;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * stripeW, 0, stripeW, 256);
  }

  // Subtle fabric fold shading & scalloped bottom hem
  const shadeGrad = ctx.createLinearGradient(0, 0, 0, 256);
  shadeGrad.addColorStop(0, 'rgba(30, 18, 12, 0.22)');
  shadeGrad.addColorStop(0.75, 'rgba(30, 18, 12, 0.04)');
  shadeGrad.addColorStop(1, 'rgba(30, 18, 12, 0.32)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#3f221b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 232);
  ctx.lineTo(256, 232);
  ctx.stroke();

  paintPaperGrain(ctx, 256, 256, 19, 0.045);
  tex.update();
  return tex;
}

export function createShutteredWindowTexture(
  scene: Scene,
  name: string,
  shutterHex = '#598d84'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 384 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 256, 384);

  // Stone arch surround
  ctx.fillStyle = '#e6d6b8';
  ctx.strokeStyle = '#75624a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(42, 356);
  ctx.lineTo(42, 134);
  ctx.arc(128, 134, 86, Math.PI, 0);
  ctx.lineTo(214, 356);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm shadowed arched glass interior
  const glassGrad = ctx.createLinearGradient(0, 72, 0, 344);
  glassGrad.addColorStop(0, '#273647');
  glassGrad.addColorStop(0.55, '#3b4e63');
  glassGrad.addColorStop(1, '#584a3c');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(58, 342);
  ctx.lineTo(58, 134);
  ctx.arc(128, 134, 70, Math.PI, 0);
  ctx.lineTo(198, 342);
  ctx.closePath();
  ctx.fill();

  // Window mullions
  ctx.strokeStyle = '#d9c5a2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 64);
  ctx.lineTo(128, 342);
  ctx.moveTo(58, 178);
  ctx.lineTo(198, 178);
  ctx.moveTo(58, 260);
  ctx.lineTo(198, 260);
  ctx.stroke();

  // Iconic 1947 Cairo teal-sage louvered wooden shutters (شيش) open on both sides
  for (const sx of [10, 202]) {
    ctx.fillStyle = shutterHex;
    ctx.strokeStyle = '#2d4b46';
    ctx.lineWidth = 3;
    ctx.fillRect(sx, 118, 44, 224);
    ctx.strokeRect(sx, 118, 44, 224);

    ctx.strokeStyle = 'rgba(26, 48, 44, 0.55)';
    ctx.lineWidth = 2;
    for (let ly = 132; ly < 332; ly += 14) {
      ctx.beginPath();
      ctx.moveTo(sx + 6, ly);
      ctx.lineTo(sx + 38, ly);
      ctx.stroke();
    }
  }

  // Stone sill
  ctx.fillStyle = '#d5c19e';
  ctx.strokeStyle = '#6c5a44';
  ctx.lineWidth = 3;
  ctx.fillRect(28, 344, 200, 22);
  ctx.strokeRect(28, 344, 200, 22);

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

export function createVintagePosterTexture(
  scene: Scene,
  name: string,
  variant: 'cinema' | 'opera' | 'tram' = 'cinema'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 384 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  const palette =
    variant === 'opera'
      ? { bg: '#efe2c6', accent: '#7c222a', ink: '#261d18', band: '#c4984c' }
      : variant === 'tram'
        ? { bg: '#eae1cc', accent: '#23564c', ink: '#231c18', band: '#b55233' }
        : { bg: '#f1e5cb', accent: '#96322c', ink: '#221b17', band: '#2f4b57' };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 256, 384);

  // Art Deco double border
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 356);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 208, 336);

  // Header band
  ctx.fillStyle = palette.accent;
  ctx.fillRect(32, 36, 192, 54);

  // Stylized Art Deco geometric emblem (clean, zero garbled text)
  ctx.fillStyle = palette.band;
  ctx.beginPath();
  ctx.arc(128, 192, 66, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.moveTo(128, 138);
  ctx.lineTo(176, 192);
  ctx.lineTo(128, 246);
  ctx.lineTo(80, 192);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(128, 192, 22, 0, Math.PI * 2);
  ctx.fill();

  // Footer ornamental stripes
  ctx.fillStyle = palette.ink;
  ctx.fillRect(42, 294, 172, 10);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(62, 316, 132, 8);
  ctx.fillStyle = palette.ink;
  ctx.fillRect(84, 336, 88, 6);

  paintPaperGrain(ctx, 256, 384, 23, 0.08);
  tex.update();
  return tex;
}

/**
 * Layered 2D paper-cutout 1947 Cairo skyline (domes, minarets, palms, clouds)
 * inspired by the warm tactile paper-diorama art direction.
 */
export function createCairoSkylineTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 1024, height: 384 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 1024, 384);

  // Soft paper-cutout clouds
  ctx.fillStyle = 'rgba(246, 234, 214, 0.85)';
  for (const [cx, cy, rx] of [
    [180, 92, 74],
    [540, 74, 88],
    [840, 104, 68],
  ]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - rx * 0.42, cy + 8, rx * 0.48, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + rx * 0.42, cy + 8, rx * 0.45, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Back silhouette layer (soft warm desert rose/taupe)
  ctx.fillStyle = '#c8ac94';
  ctx.beginPath();
  ctx.moveTo(0, 384);
  ctx.lineTo(0, 230);
  ctx.lineTo(120, 230);
  ctx.lineTo(120, 185);
  ctx.lineTo(220, 185);
  ctx.lineTo(220, 240);
  ctx.lineTo(410, 240);
  ctx.lineTo(410, 195);
  ctx.lineTo(540, 195);
  ctx.lineTo(540, 235);
  ctx.lineTo(740, 235);
  ctx.lineTo(740, 188);
  ctx.lineTo(900, 188);
  ctx.lineTo(900, 228);
  ctx.lineTo(1024, 228);
  ctx.lineTo(1024, 384);
  ctx.closePath();
  ctx.fill();

  // Iconic Cairo mosque domes & slender minarets
  const drawMinaret = (x: number, baseY: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x - 10, baseY - h * 0.6, 20, h * 0.6);
    ctx.fillRect(x - 14, baseY - h * 0.64, 28, 8);
    ctx.fillRect(x - 7, baseY - h * 0.88, 14, h * 0.24);
    ctx.beginPath();
    ctx.moveTo(x - 8, baseY - h * 0.88);
    ctx.quadraticCurveTo(x, baseY - h * 1.06, x + 8, baseY - h * 0.88);
    ctx.closePath();
    ctx.fill();
  };

  const drawDome = (x: number, baseY: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, baseY, r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 2, baseY - r - 18, 4, 18);
  };

  const drawPalm = (x: number, baseY: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + 8, baseY - 46, x + 4, baseY - 92);
    ctx.stroke();

    ctx.lineWidth = 4;
    for (const angle of [-2.4, -1.9, -1.2, -0.5, 0.1, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(x + 4, baseY - 90);
      ctx.quadraticCurveTo(
        x + 4 + Math.cos(angle) * 24,
        baseY - 98 + Math.sin(angle) * 14,
        x + 4 + Math.cos(angle) * 40,
        baseY - 76 + Math.sin(angle) * 22
      );
      ctx.stroke();
    }
  };

  drawMinaret(168, 232, 168, '#b6977d');
  drawDome(322, 240, 56, '#b6977d');
  drawMinaret(446, 224, 152, '#b6977d');
  drawDome(636, 238, 48, '#b6977d');
  drawMinaret(812, 224, 162, '#b6977d');

  drawPalm(248, 250, '#9c7e65');
  drawPalm(718, 248, '#9c7e65');

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

export function createVintageTileTexture(
  scene: Scene,
  name: string,
  primaryHex = '#dfd5c2',
  secondaryHex = '#425256'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const tile = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const px = x * tile;
      const py = y * tile;
      ctx.fillStyle = (x + y) % 2 === 0 ? primaryHex : secondaryHex;
      ctx.fillRect(px, py, tile, tile);

      // Classic 1940s Cairo diamond center motif
      ctx.fillStyle = (x + y) % 2 === 0 ? secondaryHex : primaryHex;
      ctx.beginPath();
      ctx.moveTo(px + tile / 2, py + 14);
      ctx.lineTo(px + tile - 14, py + tile / 2);
      ctx.lineTo(px + tile / 2, py + tile - 14);
      ctx.lineTo(px + 14, py + tile / 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(42, 34, 28, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, tile, tile);
    }
  }
  tex.update();
  return tex;
}
