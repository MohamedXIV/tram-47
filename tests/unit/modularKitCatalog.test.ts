import { describe, expect, it } from 'vitest';
import {
  getModularKitModuleById,
  getModularKitModulesByBatch,
  getModularKitModulesByCategory,
  modularKitCatalog,
  resolveModularKitUrl,
} from '../../src/world/modularKitCatalog';

describe('modularKitCatalog (v3.0.0)', () => {
  it('contains all 10 v1 core, 16 v2, and 5 v3 Batch C Blender 5.2.4 LTS modules', () => {
    expect(modularKitCatalog.version).toBe('3.0.0');
    expect(modularKitCatalog.blenderVersion).toBe('5.2.4 LTS');
    expect(modularKitCatalog.modules).toHaveLength(31);

    expect(getModularKitModulesByBatch('v1_core')).toHaveLength(10);
    expect(getModularKitModulesByBatch('v2_hara_street')).toHaveLength(8);
    expect(getModularKitModulesByBatch('v2_interiors_villa')).toHaveLength(8);
    expect(getModularKitModulesByBatch('v3_batch_c')).toHaveLength(5);
  });

  it('has unique IDs and valid .glb filenames across every module', () => {
    const ids = new Set<string>();
    const files = new Set<string>();

    for (const mod of modularKitCatalog.modules) {
      expect(ids.has(mod.id)).toBe(false);
      expect(files.has(mod.glbFile)).toBe(false);
      expect(mod.glbFile.endsWith('.glb')).toBe(true);
      expect(mod.widthM).toBeGreaterThan(0);
      expect(mod.heightM).toBeGreaterThan(0);
      ids.add(mod.id);
      files.add(mod.glbFile);
    }
  });

  it('resolves module lookups and URLs properly', () => {
    const tram = getModularKitModuleById('hero_tram_47_car');
    expect(tram).toBeDefined();
    expect(tram?.batch).toBe('v3_batch_c');
    expect(resolveModularKitUrl('hero_tram_47_car')).toBe(
      '/assets/models/hero_tram_47_car.glb'
    );

    const interiors = getModularKitModulesByCategory('interior_prop');
    expect(interiors.length).toBeGreaterThanOrEqual(5);

    expect(() => resolveModularKitUrl('does_not_exist')).toThrow(
      'Unknown modular kit module'
    );
  });
});
