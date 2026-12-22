import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  type BaseTexture,
} from '@babylonjs/core';
import { createPaintedShellPBRMaterial } from './pbrShellMaterial';
import { SpringBone2D, type SpringBoneConfig } from './springBone';

export type CharacterAnimState = 'idle' | 'walk' | 'talk';

export interface SpritesheetRowSpec {
  /** Zero-based row index from top of spritesheet */
  row: number;
  /** Number of animation frames in this row */
  frames: number;
  /** Playback speed in frames per second */
  fps: number;
  /** Per-frame neck offset in world units so a static head bobs naturally with the body */
  neckAnchors: ReadonlyArray<{ dx: number; dy: number }>;
}

export interface ModularSpritesheetLayout {
  columns: number;
  rows: number;
  animations: Record<CharacterAnimState, SpritesheetRowSpec>;
}

export interface ModularLayerMaps {
  albedo: BaseTexture;
  normal?: BaseTexture;
  orm?: BaseTexture;
  emissive?: BaseTexture;
}

export interface ModularCharacterConfig {
  name: string;
  width?: number;
  height?: number;
  /** Body / outfit spritesheet (swappable across characters: Effendi suit, galabeya, 1947 dress) */
  body: ModularLayerMaps;
  layout: ModularSpritesheetLayout;
  /** Independent head sprite (swappable without redrawing walk cycles) */
  head: ModularLayerMaps;
  headSize?: { width: number; height: number };
  /** Base neck mount position relative to root (feet pivot at y = 0) */
  baseNeckPosition?: { x: number; y: number };
  /** Optional hat / scarf / prop layer driven by SpringBone2D secondary animation */
  accessory?: {
    maps: ModularLayerMaps;
    width: number;
    height: number;
    offsetFromHead: { x: number; y: number };
    spring?: SpringBoneConfig;
  };
}

export interface SpritesheetUVRect {
  uScale: number;
  vScale: number;
  uOffset: number;
  vOffset: number;
}

/**
 * Pure UV math for Babylon.js Texture offset/scale on a top-left-origin spritesheet.
 */
export function computeSpritesheetUV(
  columns: number,
  rows: number,
  frameIndex: number,
  rowIndex: number
): SpritesheetUVRect {
  const safeCols = Math.max(1, columns);
  const safeRows = Math.max(1, rows);
  const col = ((frameIndex % safeCols) + safeCols) % safeCols;
  const row = Math.max(0, Math.min(safeRows - 1, rowIndex));

  const uScale = 1 / safeCols;
  const vScale = 1 / safeRows;
  const uOffset = col * uScale;
  // Babylon V=0 is bottom of image, so invert row index from top
  const vOffset = (safeRows - 1 - row) * vScale;

  return { uScale, vScale, uOffset, vOffset };
}

/**
 * Resolves the neck anchor offset for a given animation state and frame index.
 */
export function getNeckAnchorOffset(
  layout: ModularSpritesheetLayout,
  state: CharacterAnimState,
  frameIndex: number
): { dx: number; dy: number } {
  const spec = layout.animations[state];
  if (!spec || spec.neckAnchors.length === 0) return { dx: 0, dy: 0 };
  const idx =
    ((frameIndex % spec.neckAnchors.length) + spec.neckAnchors.length) %
    spec.neckAnchors.length;
  return spec.neckAnchors[idx];
}

export interface ModularCharacterRig {
  root: TransformNode;
  bodyMesh: Mesh;
  headMesh: Mesh;
  accessoryMesh: Mesh | null;
  shadow: Mesh;
  setFacing: (dir: -1 | 1) => void;
  update: (
    dt: number,
    animState: CharacterAnimState,
    windX?: number
  ) => void;
  dispose: () => void;
}

/**
 * Method A/1: Layered Paper-Doll Modular 2D Character Rig with PBR Maps & Spring-Bone Secondary Motion.
 *
 * Layer stack (micro Z-offset prevents Z-fighting under telephoto camera):
 *   z =  0.00 -> Body / Outfit spritesheet (walk/idle/talk)
 *   z = -0.01 -> Swappable Head sprite tracked to per-frame neck anchor + gentle spring follow-through
 *   z = -0.02 -> Optional Hat / Tassel / Scarf driven by SpringBone2D secondary animation
 */
export function createModularCharacterRig(
  scene: Scene,
  config: ModularCharacterConfig
): ModularCharacterRig {
  const width = config.width ?? 1.15;
  const height = config.height ?? 1.72;
  const baseNeck = config.baseNeckPosition ?? { x: 0, y: 1.32 };
  const headSize = config.headSize ?? { width: 0.56, height: 0.56 };

  const root = new TransformNode(`${config.name}_modular_root`, scene);
  const flipRoot = new TransformNode(`${config.name}_flip`, scene);
  flipRoot.parent = root;

  const bodyMesh = MeshBuilder.CreatePlane(
    `${config.name}_body`,
    { width, height },
    scene
  );
  bodyMesh.position.y = height / 2;
  bodyMesh.position.z = 0;
  bodyMesh.parent = flipRoot;
  bodyMesh.material = createPaintedShellPBRMaterial(scene, {
    name: `${config.name}_body_pbr`,
    albedoTexture: config.body.albedo,
    normalTexture: config.body.normal,
    ormTexture: config.body.orm,
    emissiveTexture: config.body.emissive,
    alphaCutout: true,
    roughness: 0.9,
  });

  const headMesh = MeshBuilder.CreatePlane(
    `${config.name}_head`,
    { width: headSize.width, height: headSize.height },
    scene
  );
  headMesh.position.set(baseNeck.x, baseNeck.y, -0.01);
  headMesh.parent = flipRoot;
  headMesh.material = createPaintedShellPBRMaterial(scene, {
    name: `${config.name}_head_pbr`,
    albedoTexture: config.head.albedo,
    normalTexture: config.head.normal,
    ormTexture: config.head.orm,
    emissiveTexture: config.head.emissive,
    alphaCutout: true,
    roughness: 0.86,
  });

  let accessoryMesh: Mesh | null = null;
  let accessorySpring: SpringBone2D | null = null;
  if (config.accessory) {
    accessoryMesh = MeshBuilder.CreatePlane(
      `${config.name}_accessory`,
      { width: config.accessory.width, height: config.accessory.height },
      scene
    );
    accessoryMesh.position.set(
      config.accessory.offsetFromHead.x,
      config.accessory.offsetFromHead.y,
      -0.01
    );
    accessoryMesh.parent = headMesh;
    accessoryMesh.material = createPaintedShellPBRMaterial(scene, {
      name: `${config.name}_accessory_pbr`,
      albedoTexture: config.accessory.maps.albedo,
      normalTexture: config.accessory.maps.normal,
      ormTexture: config.accessory.maps.orm,
      emissiveTexture: config.accessory.maps.emissive,
      alphaCutout: true,
      roughness: 0.85,
    });
    accessorySpring = new SpringBone2D(
      config.accessory.spring ?? {
        stiffness: 140,
        damping: 12,
        gravityY: -0.35,
        maxDisplacement: 0.14,
      }
    );
  }

  const headSpring = new SpringBone2D({
    stiffness: 180,
    damping: 18,
    gravityY: 0,
    maxDisplacement: 0.05,
  });

  const shadow = MeshBuilder.CreateDisc(
    `${config.name}_shadow`,
    { radius: 0.44, tessellation: 24 },
    scene
  );
  shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.parent = root;

  const shadowMat = new StandardMaterial(`${config.name}_shadow_mat`, scene);
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.alpha = 0.42;
  shadow.material = shadowMat;

  let currentAnim: CharacterAnimState = 'idle';
  let animElapsed = 0;

  const applyBodyUV = (tex: BaseTexture | undefined, rect: SpritesheetUVRect) => {
    if (!tex || !(tex instanceof Texture)) return;
    tex.uScale = rect.uScale;
    tex.vScale = rect.vScale;
    tex.uOffset = rect.uOffset;
    tex.vOffset = rect.vOffset;
  };

  return {
    root,
    bodyMesh,
    headMesh,
    accessoryMesh,
    shadow,
    setFacing: (dir) => {
      flipRoot.scaling.x = dir;
    },
    update: (dt, animState, windX = 0) => {
      if (animState !== currentAnim) {
        currentAnim = animState;
        animElapsed = 0;
      } else {
        animElapsed += dt;
      }

      const spec = config.layout.animations[currentAnim];
      const frame =
        spec.frames > 0 ? Math.floor(animElapsed * spec.fps) % spec.frames : 0;
      const uv = computeSpritesheetUV(
        config.layout.columns,
        config.layout.rows,
        frame,
        spec.row
      );

      applyBodyUV(config.body.albedo, uv);
      applyBodyUV(config.body.normal, uv);
      applyBodyUV(config.body.orm, uv);
      applyBodyUV(config.body.emissive, uv);

      const anchor = getNeckAnchorOffset(config.layout, currentAnim, frame);
      const headFollow = headSpring.step(
        dt,
        root.position.x + anchor.dx,
        root.position.y + baseNeck.y + anchor.dy,
        windX * 0.25
      );
      headMesh.position.x = baseNeck.x + anchor.dx + headFollow.offsetX * 0.35;
      headMesh.position.y = baseNeck.y + anchor.dy + headFollow.offsetY * 0.35;

      if (accessoryMesh && accessorySpring && config.accessory) {
        const springSt = accessorySpring.step(
          dt,
          root.position.x + headMesh.position.x,
          root.position.y + headMesh.position.y,
          windX
        );
        accessoryMesh.position.x =
          config.accessory.offsetFromHead.x + springSt.offsetX * 0.5;
        accessoryMesh.position.y =
          config.accessory.offsetFromHead.y + springSt.offsetY * 0.5;
        accessoryMesh.rotation.z = -springSt.angleRad * 0.35;
      }
    },
    dispose: () => {
      root.dispose(false, true);
    },
  };
}
