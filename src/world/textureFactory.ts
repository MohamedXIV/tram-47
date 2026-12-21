import { DynamicTexture, Scene } from '@babylonjs/core';

/**
 * Curated full-color 1947 Cairo procedural textures authored for the
 * Color Master -> Monochrome Cinema LUT pipeline (zero garbled signage).
 */
export function createCairoStoneTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#b9a68b';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  ctx.strokeStyle = '#7e6f5b';
  ctx.lineWidth = 2;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 32;
    for (let x = -32; x < 256; x += 64) {
      const shade = ((r * 7 + x) % 3) * 6;
      ctx.fillStyle = `rgb(${182 + shade}, ${163 + shade}, ${136 + shade})`;
      ctx.fillRect(x + offset + 1, y + 1, 62, rowH - 2);
      ctx.strokeRect(x + offset, y, 64, rowH);
    }
  }
  tex.update();
  return tex;
}

export function createMashrabiyaTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#2d1c12';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#6b472d';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8b6140';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 122);
  tex.update();
  return tex;
}

export function createCobblestoneTexture(
  scene: Scene,
  name: string
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#4e473f';
  ctx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 12; r++) {
    const y = r * 22;
    const off = (r % 2) * 16;
    for (let c = -1; c < 9; c++) {
      const x = c * 32 + off;
      const tone = 92 + ((r * 13 + c * 7) % 24);
      ctx.fillStyle = `rgb(${tone}, ${tone - 6}, ${tone - 14})`;
      ctx.fillRect(x + 2, y + 2, 28, 18);
    }
  }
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
    }
  }
  tex.update();
  return tex;
}
