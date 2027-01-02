import { AbstractMesh, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import rawCatalog from '../../content/world/modular_kit_v1.json';

export type ModularKitCategory =
  | 'structural_bay'
  | 'snap_trim'
  | 'street_prop'
  | 'street_surface'
  | 'skyline_backdrop'
  | 'interior_prop';

export type ModularKitBatch =
  | 'v1_core'
  | 'v2_hara_street'
  | 'v2_interiors_villa'
  | 'v3_batch_c';

export interface ModularKitModule {
  id: string;
  category: ModularKitCategory;
  batch: ModularKitBatch;
  glbFile: string;
  sizeKB?: number;
  widthM: number;
  heightM: number;
  sockets: string[];
}

export interface ModularKitCatalog {
  kitId: string;
  version: string;
  blenderVersion?: string;
  artDirection: string;
  status: string;
  driveFolderId: string;
  grid: {
    unitWidthMeters: number;
    fullBayWidthMeters: number;
    groundFloorHeightMeters: number;
    upperFloorHeightMeters: number;
    parapetHeightMeters: number;
    pivot: string;
    zLayers: Record<string, number>;
  };
  modules: ModularKitModule[];
}

export const MODULAR_KIT_BASE_URL = '/assets/models/';

export const modularKitCatalog: ModularKitCatalog =
  rawCatalog as ModularKitCatalog;

export function getModularKitModuleById(
  id: string
): ModularKitModule | undefined {
  return modularKitCatalog.modules.find((mod) => mod.id === id);
}

export function getModularKitModulesByCategory(
  category: ModularKitCategory
): ModularKitModule[] {
  return modularKitCatalog.modules.filter((mod) => mod.category === category);
}

export function getModularKitModulesByBatch(
  batch: ModularKitBatch
): ModularKitModule[] {
  return modularKitCatalog.modules.filter((mod) => mod.batch === batch);
}

export function resolveModularKitUrl(
  moduleId: string,
  baseUrl: string = MODULAR_KIT_BASE_URL
): string {
  const mod = getModularKitModuleById(moduleId);
  if (!mod) {
    throw new Error(`Unknown modular kit module: ${moduleId}`);
  }
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}${mod.glbFile}`;
}

export interface LoadModularKitOptions {
  position?: Vector3;
  rotationY?: number;
  scaling?: number;
  baseUrl?: string;
}

/**
 * Loads a registered Blender `.glb` modular diorama asset into a Babylon.js scene.
 * Assumes bottom-center pivot (X=0, Y=0, Z=0) per docs/ART_PIPELINE.md.
 * Returns null gracefully if the binary is not yet deployed at `baseUrl`.
 */
export async function loadModularKitAsset(
  scene: Scene,
  moduleId: string,
  options: LoadModularKitOptions = {}
): Promise<AbstractMesh[] | null> {
  const mod = getModularKitModuleById(moduleId);
  if (!mod) return null;

  const baseUrl = options.baseUrl ?? MODULAR_KIT_BASE_URL;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  try {
    const result = await SceneLoader.ImportMeshAsync(
      '',
      normalizedBase,
      mod.glbFile,
      scene
    );
    const root = result.meshes[0];
    if (root) {
      if (options.position) root.position.copyFrom(options.position);
      if (typeof options.rotationY === 'number') {
        root.rotation.y = options.rotationY;
      }
      if (typeof options.scaling === 'number') {
        root.scaling.setAll(options.scaling);
      }
    }
    return result.meshes;
  } catch {
    return null;
  }
}
