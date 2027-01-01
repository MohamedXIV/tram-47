import { AbstractMesh, Scene, Vector3 } from '@babylonjs/core';
import { loadModularKitAsset } from './modularKitCatalog';

export type DioramaSceneId =
  | 'street'
  | 'hara_alley'
  | 'apartment'
  | 'staircase'
  | 'hara_room'
  | 'villa_garden'
  | 'villa_salon';

export interface ModularKitPlacement {
  moduleId: string;
  position: { x: number; y: number; z: number };
  rotationY?: number;
  scaling?: number;
}

/**
 * Phase 10 (T-41): Data-driven placements linking all 16 Blender 5.2.4 LTS
 * modular diorama v2 `.glb` assets into Tram 47's 3D scenes.
 * Every coordinate respects the bottom-center pivot convention (docs/ART_PIPELINE.md).
 */
export const MODULAR_KIT_PLACEMENTS: Record<
  DioramaSceneId,
  readonly ModularKitPlacement[]
> = {
  street: [
    {
      moduleId: 'street_ful_cart_1947',
      position: { x: -4.2, y: 0, z: 1.45 },
      rotationY: 0.12,
    },
    {
      moduleId: 'street_newspaper_kiosk_1947',
      position: { x: 3.4, y: 0, z: 1.62 },
    },
    {
      moduleId: 'prop_wrought_iron_sign_bracket',
      position: { x: 1.0, y: 2.95, z: 1.98 },
    },
    {
      moduleId: 'prop_bougainvillea_mint_crate',
      position: { x: -0.4, y: 0, z: 1.72 },
    },
    {
      moduleId: 'street_hanging_brass_lantern',
      position: { x: -1.5, y: 2.75, z: 1.45 },
    },
  ],
  hara_alley: [
    {
      moduleId: 'hara_mashrabiya_balcony',
      position: { x: -0.8, y: 2.95, z: 1.48 },
    },
    {
      moduleId: 'hara_arched_doorway_teal',
      position: { x: -1.8, y: 0, z: 1.58 },
    },
    {
      moduleId: 'street_ahwa_cafe_table_set',
      position: { x: 1.5, y: 0, z: 1.32 },
    },
    {
      moduleId: 'street_hanging_brass_lantern',
      position: { x: 0.2, y: 3.1, z: 1.05 },
    },
    {
      moduleId: 'prop_bougainvillea_mint_crate',
      position: { x: 2.9, y: 0, z: 1.48 },
    },
  ],
  apartment: [
    {
      moduleId: 'interior_cairo_woven_rug',
      position: { x: 0, y: 0.01, z: 0.35 },
    },
    {
      moduleId: 'interior_velvet_armchair_teal',
      position: { x: -1.6, y: 0, z: 0.75 },
      rotationY: 0.45,
    },
    {
      moduleId: 'interior_radio_gramophone_table',
      position: { x: 1.65, y: 0, z: 1.95 },
    },
    {
      moduleId: 'interior_beechwood_bookshelf',
      position: { x: -2.2, y: 0, z: 2.15 },
    },
    {
      moduleId: 'interior_brass_floor_lamp',
      position: { x: -0.85, y: 0, z: 1.75 },
    },
  ],
  staircase: [
    {
      moduleId: 'staircase_marble_banister_unit',
      position: { x: 0.15, y: 0, z: 1.25 },
    },
    {
      moduleId: 'street_hanging_brass_lantern',
      position: { x: 0.15, y: 3.05, z: 1.1 },
    },
  ],
  hara_room: [
    {
      moduleId: 'interior_cairo_woven_rug',
      position: { x: 0, y: 0.01, z: 0.35 },
      scaling: 0.85,
    },
    {
      moduleId: 'interior_radio_gramophone_table',
      position: { x: 1.45, y: 0, z: 1.75 },
    },
    {
      moduleId: 'prop_bougainvillea_mint_crate',
      position: { x: -1.75, y: 0, z: 1.65 },
      scaling: 0.85,
    },
  ],
  villa_garden: [
    {
      moduleId: 'villa_fluted_limestone_column',
      position: { x: -2.6, y: 0, z: 1.45 },
    },
    {
      moduleId: 'villa_fluted_limestone_column',
      position: { x: 2.6, y: 0, z: 1.45 },
    },
    {
      moduleId: 'prop_bougainvillea_mint_crate',
      position: { x: -1.5, y: 0, z: 1.35 },
    },
    {
      moduleId: 'street_hanging_brass_lantern',
      position: { x: 0, y: 3.2, z: 1.25 },
    },
  ],
  villa_salon: [
    {
      moduleId: 'villa_french_arched_window',
      position: { x: 0, y: 0.85, z: 2.62 },
    },
    {
      moduleId: 'villa_fluted_limestone_column',
      position: { x: -3.2, y: 0, z: 2.2 },
    },
    {
      moduleId: 'villa_fluted_limestone_column',
      position: { x: 3.2, y: 0, z: 2.2 },
    },
    {
      moduleId: 'interior_cairo_woven_rug',
      position: { x: 0, y: 0.01, z: 0.45 },
      scaling: 1.2,
    },
    {
      moduleId: 'interior_velvet_armchair_teal',
      position: { x: -1.25, y: 0, z: 0.35 },
      rotationY: 0.52,
    },
    {
      moduleId: 'interior_beechwood_bookshelf',
      position: { x: -2.45, y: 0, z: 2.35 },
    },
    {
      moduleId: 'interior_brass_floor_lamp',
      position: { x: -0.45, y: 0, z: 1.65 },
    },
  ],
};

export function getPlacementsForScene(
  sceneId: DioramaSceneId
): readonly ModularKitPlacement[] {
  return MODULAR_KIT_PLACEMENTS[sceneId];
}

/**
 * Concurrently attempts to load all registered modular kit `.glb` assets
 * for the given scene. Returns an empty array gracefully if binaries are not
 * yet hosted at `/assets/models/`.
 */
export async function hydrateSceneModularKit(
  scene: Scene,
  sceneId: DioramaSceneId,
  baseUrl?: string
): Promise<AbstractMesh[]> {
  const placements = MODULAR_KIT_PLACEMENTS[sceneId];
  const results = await Promise.all(
    placements.map((item) =>
      loadModularKitAsset(scene, item.moduleId, {
        position: new Vector3(
          item.position.x,
          item.position.y,
          item.position.z
        ),
        rotationY: item.rotationY,
        scaling: item.scaling,
        baseUrl,
      })
    )
  );
  return results.flatMap((meshes) => meshes ?? []);
}
