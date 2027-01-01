import { describe, expect, it } from 'vitest';
import {
  getModularKitModuleById,
  getModularKitModulesByBatch,
} from '../../src/world/modularKitCatalog';
import {
  getPlacementsForScene,
  MODULAR_KIT_PLACEMENTS,
  type DioramaSceneId,
} from '../../src/world/modularKitPlacements';

const ALL_SCENES: DioramaSceneId[] = [
  'street',
  'hara_alley',
  'venue_interior',
  'apartment',
  'staircase',
  'hara_room',
  'villa_garden',
  'villa_salon',
];

describe('modularKitPlacements (T-41 & T-42)', () => {
  it('references only valid registered module IDs with finite coordinates', () => {
    for (const sceneId of ALL_SCENES) {
      const items = getPlacementsForScene(sceneId);
      expect(items.length).toBeGreaterThan(0);

      for (const item of items) {
        expect(getModularKitModuleById(item.moduleId)).toBeDefined();
        expect(Number.isFinite(item.position.x)).toBe(true);
        expect(Number.isFinite(item.position.y)).toBe(true);
        expect(Number.isFinite(item.position.z)).toBe(true);
        if (item.scaling !== undefined) {
          expect(item.scaling).toBeGreaterThan(0);
        }
        if (item.replacesMeshes !== undefined) {
          expect(item.replacesMeshes.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('places every single v2 and v3 Batch C Blender 5.2.4 LTS module in at least one scene', () => {
    const usedIds = new Set<string>();
    for (const placements of Object.values(MODULAR_KIT_PLACEMENTS)) {
      for (const p of placements) {
        usedIds.add(p.moduleId);
      }
    }

    const activeModules = [
      ...getModularKitModulesByBatch('v2_hara_street'),
      ...getModularKitModulesByBatch('v2_interiors_villa'),
      ...getModularKitModulesByBatch('v3_batch_c'),
    ];
    expect(activeModules).toHaveLength(21);

    for (const mod of activeModules) {
      expect(usedIds.has(mod.id)).toBe(true);
    }
  });
});
