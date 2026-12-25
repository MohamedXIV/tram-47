import { describe, expect, it } from 'vitest';
import {
  createCairoSkylineTexture,
  createCairoStoneTexture,
  createCobblestoneTexture,
  createMashrabiyaTexture,
  createShutteredWindowTexture,
  createSidewalkFlagstoneTexture,
  createStripedAwningTexture,
  createVintagePosterTexture,
  createVintageTileTexture,
  createWarmPlasterTexture,
  DIORAMA_TEXTURE_CATALOG,
} from '../../src/world/textureFactory';

describe('Phase 9 (T-37): 1947 Cairo Paper-Diorama Textures & 2D Architectural Accents', () => {
  it('registers all tactile masonry, ground, 2D facade, and skyline textures in the catalog', () => {
    const ids = DIORAMA_TEXTURE_CATALOG.map((entry) => entry.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'cairo_stone',
        'warm_plaster',
        'cobblestone',
        'sidewalk_flagstone',
        'striped_awning',
        'shuttered_window',
        'vintage_poster',
        'cairo_skyline',
      ])
    );

    for (const entry of DIORAMA_TEXTURE_CATALOG) {
      expect(entry.width).toBeGreaterThanOrEqual(256);
      expect(entry.height).toBeGreaterThanOrEqual(256);
    }
  });

  it('exports all procedural 2D/3D diorama texture generators', () => {
    expect(typeof createCairoStoneTexture).toBe('function');
    expect(typeof createWarmPlasterTexture).toBe('function');
    expect(typeof createCobblestoneTexture).toBe('function');
    expect(typeof createSidewalkFlagstoneTexture).toBe('function');
    expect(typeof createMashrabiyaTexture).toBe('function');
    expect(typeof createVintageTileTexture).toBe('function');
    expect(typeof createStripedAwningTexture).toBe('function');
    expect(typeof createShutteredWindowTexture).toBe('function');
    expect(typeof createVintagePosterTexture).toBe('function');
    expect(typeof createCairoSkylineTexture).toBe('function');
  });
});
