import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';
import {
  createModularCharacterRig,
  type ModularCharacterRig,
  type ModularSpritesheetLayout,
} from './modularCharacterRig';
import type { ResolvedPlayerVisuals } from '../sim/rules';
import { createPaintedShellPBRMaterial } from './pbrShellMaterial';
import type { SpringBoneConfig } from './springBone';

const DEFAULT_PLAYER_VISUALS: ResolvedPlayerVisuals = {
  equippedBySlot: {},
  bodyStyle: 'effendi_suit',
  headStyle: 'classic',
  hatStyle: 'tarboosh_classic',
  hasSilverCane: false,
  hasMonocle: false,
  visualKey: 'effendi_suit|classic|tarboosh_classic',
};

let currentPlayerVisuals: ResolvedPlayerVisuals = DEFAULT_PLAYER_VISUALS;
const playerVisualListeners = new Set<(visuals: ResolvedPlayerVisuals) => void>();

/**
 * Broadcasts updated player RulePack visuals (body attire, grooming, tarboosh, cane, monocle)
 * to any active 3D scene player rig in real time.
 */
export function setGlobalPlayerVisuals(visuals: ResolvedPlayerVisuals): void {
  if (visuals.visualKey === currentPlayerVisuals.visualKey) return;
  currentPlayerVisuals = visuals;
  for (const listener of playerVisualListeners) {
    listener(visuals);
  }
}

function drawPlayerCanvas(
  ctx: CanvasRenderingContext2D,
  visuals: ResolvedPlayerVisuals
): void {
  ctx.clearRect(0, 0, 256, 384);

  if (visuals.bodyStyle === 'baladi_galabeya') {
    // Crisp Baladi Galabeya + warm brown sediri vest
    ctx.fillStyle = '#ece2cc';
    ctx.beginPath();
    ctx.moveTo(86, 124);
    ctx.lineTo(170, 124);
    ctx.lineTo(182, 356);
    ctx.lineTo(74, 356);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5e4633';
    ctx.fillRect(86, 124, 32, 92);
    ctx.fillRect(138, 124, 32, 92);

    ctx.strokeStyle = '#9a7d55';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 126);
    ctx.lineTo(128, 182);
    ctx.stroke();

    ctx.fillStyle = '#2d231c';
    ctx.beginPath();
    ctx.ellipse(110, 360, 16, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(146, 360, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const isTailored = visuals.bodyStyle === 'soliman_tailored';
    // Trousers
    ctx.fillStyle = isTailored ? '#161b24' : '#2d343e';
    ctx.fillRect(102, 232, 22, 126);
    ctx.fillRect(132, 232, 22, 126);

    // Shoes
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(113, 360, 18, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(145, 360, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jacket
    ctx.fillStyle = isTailored ? '#1e2430' : '#4c5869';
    ctx.fillRect(84, 126, 88, 114);

    if (isTailored) {
      ctx.strokeStyle = '#364154';
      ctx.lineWidth = 2;
      for (const px of [96, 108, 148, 160]) {
        ctx.beginPath();
        ctx.moveTo(px, 128);
        ctx.lineTo(px, 236);
        ctx.stroke();
      }
    }

    // Crisp shirt V
    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath();
    ctx.moveTo(114, 126);
    ctx.lineTo(142, 126);
    ctx.lineTo(128, 178);
    ctx.closePath();
    ctx.fill();

    // Silk tie
    ctx.fillStyle = isTailored ? '#9a1d28' : '#7c2d2d';
    ctx.fillRect(124, 132, 8, 42);

    if (isTailored) {
      // Ivory pocket square & gold watch chain
      ctx.fillStyle = '#faf5ea';
      ctx.fillRect(146, 154, 16, 10);
      ctx.strokeStyle = '#d8ae4e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(128, 198, 22, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // Head
  ctx.fillStyle = '#dfb591';
  ctx.beginPath();
  ctx.arc(128, 92, 29, 0, Math.PI * 2);
  ctx.fill();

  // Grooming / Eyes / Mustache
  if (visuals.headStyle === 'film_star') {
    ctx.fillStyle = '#1b1411';
    ctx.beginPath();
    ctx.arc(128, 84, 28, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(116, 86, 6, 6);
    ctx.fillRect(134, 86, 6, 6);
    ctx.strokeStyle = '#1b1411';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(114, 103);
    ctx.quadraticCurveTo(128, 98, 142, 103);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#241c18';
    ctx.fillRect(116, 86, 6, 6);
    ctx.fillRect(134, 86, 6, 6);
    ctx.fillRect(118, 102, 20, 4);
  }

  // Hat
  if (visuals.hatStyle === 'taqiya_baladi') {
    ctx.fillStyle = '#f2ead9';
    ctx.beginPath();
    ctx.arc(128, 69, 27, Math.PI, Math.PI * 2);
    ctx.fill();
  } else {
    const isVelvet = visuals.hatStyle === 'tarboosh_velvet';
    ctx.fillStyle = isVelvet ? '#7c121b' : '#8b1e24';
    ctx.beginPath();
    ctx.moveTo(100, 72);
    ctx.lineTo(156, 72);
    ctx.lineTo(148, isVelvet ? 28 : 34);
    ctx.lineTo(108, isVelvet ? 28 : 34);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = isVelvet ? 5 : 4;
    ctx.beginPath();
    ctx.moveTo(148, isVelvet ? 34 : 40);
    ctx.lineTo(162, 70);
    ctx.stroke();
  }

  // Accessories
  if (visuals.hasMonocle) {
    ctx.strokeStyle = '#e0b752';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(137, 89, 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (visuals.hasSilverCane) {
    ctx.strokeStyle = '#181514';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(182, 206);
    ctx.lineTo(198, 360);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(188, 202, 10, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlayerCosmeticOverlayCanvas(
  ctx: CanvasRenderingContext2D,
  visuals: ResolvedPlayerVisuals
): void {
  ctx.clearRect(0, 0, 256, 384);

  if (visuals.bodyStyle === 'soliman_tailored') {
    // Ivory silk pocket square & subtle gold watch chain over the PBR suit
    ctx.fillStyle = '#faf5ea';
    ctx.fillRect(142, 152, 14, 9);
    ctx.strokeStyle = '#e2b95b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(128, 198, 20, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  if (visuals.hatStyle === 'tarboosh_velvet') {
    // Velvet tarboosh crimson sheen highlight & braided tassel accent
    ctx.fillStyle = 'rgba(138, 16, 28, 0.42)';
    ctx.beginPath();
    ctx.moveTo(104, 62);
    ctx.lineTo(152, 62);
    ctx.lineTo(146, 26);
    ctx.lineTo(110, 26);
    ctx.closePath();
    ctx.fill();
  }

  if (visuals.hasMonocle) {
    ctx.strokeStyle = '#e5be5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(137, 86, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(229, 190, 92, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(144, 90);
    ctx.quadraticCurveTo(152, 114, 144, 144);
    ctx.stroke();
  }

  if (visuals.hasSilverCane) {
    ctx.strokeStyle = '#191615';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(182, 204);
    ctx.lineTo(202, 360);
    ctx.stroke();

    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(188, 200, 10, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

export type CharacterSpriteVariant =
  | 'player'
  | 'bawab'
  | 'amina'
  | 'nadia'
  | 'abdo'
  | 'umm_ibrahim';

export interface Character2DRig {
  root: TransformNode;
  billboard: Mesh;
  shadow: Mesh;
}

interface ModularAssetManifest {
  id: string;
  baseUrl: string;
  body: {
    albedo: string;
    normal?: string;
    orm?: string;
    layout: ModularSpritesheetLayout;
  };
  head: {
    albedo: string;
    normal?: string;
    orm?: string;
    baseNeckPosition?: { x: number; y: number };
    size?: { width: number; height: number };
  };
  accessory?: {
    albedo: string;
    normal?: string;
    orm?: string;
    offsetFromHead: { x: number; y: number };
    size: { width: number; height: number };
    spring?: SpringBoneConfig;
  };
}

function attachPbrCutoutFallback(
  scene: Scene,
  name: string,
  root: TransformNode,
  fallbackPlane: Mesh,
  baseUrl: string
): Mesh {
  const albedo = new Texture(`${baseUrl}_albedo.png`, scene);
  const normal = new Texture(`${baseUrl}_normal.png`, scene);
  const orm = new Texture(`${baseUrl}_orm.png`, scene);

  const pbrMat = createPaintedShellPBRMaterial(scene, {
    name: `${name}_cutout_pbr`,
    albedoTexture: albedo,
    normalTexture: normal,
    ormTexture: orm,
    alphaCutout: true,
    alphaCutOff: 0.35,
    roughness: 0.9,
    metallic: 0.0,
  });
  // Keep emissive strictly zero: PBRMaterial adds emissive in linear space, so even 0.14 lifts pure blacks to ~41% gray.
  pbrMat.emissiveColor = Color3.Black();
  // Avoid double-darkening hand-painted creases or losing diffuse energy without an IBL environment texture.
  pbrMat.useAmbientOcclusionFromMetallicTextureRed = false;
  pbrMat.useMetallnessFromMetallicTextureBlue = false;
  pbrMat.usePhysicalLightFalloff = false;
  pbrMat.directIntensity = 1.35;
  pbrMat.specularIntensity = 0.12;
  // Ensure normals stay properly lit when scaling.x flips to -1 for left-facing movement.
  pbrMat.twoSidedLighting = true;
  if (pbrMat.bumpTexture) {
    pbrMat.bumpTexture.level = 0.5;
  }

  // Matches extracted 224x452 cutout aspect ratio (0.4956 * 1.72 = 0.852)
  const pbrPlane = MeshBuilder.CreatePlane(
    `${name}_pbr_card`,
    { width: 0.852, height: 1.72 },
    scene
  );
  pbrPlane.position.y = fallbackPlane.position.y;
  pbrPlane.parent = root;
  pbrPlane.material = pbrMat;
  pbrPlane.isVisible = false;

  let pbrLoaded = false;

  const syncPbrWithVisuals = (visuals: ResolvedPlayerVisuals) => {
    if (scene.isDisposed || !pbrLoaded) return;
    const useDynamicSilhouette = visuals.bodyStyle === 'baladi_galabeya';
    pbrPlane.isVisible = !useDynamicSilhouette;
    fallbackPlane.isVisible = useDynamicSilhouette;
    pbrMat.albedoColor =
      visuals.bodyStyle === 'soliman_tailored'
        ? new Color3(0.76, 0.8, 0.88)
        : Color3.White();
  };

  // Reveal seamlessly once the albedo PNG finishes loading to prevent a blank frame.
  albedo.onLoadObservable.addOnce(() => {
    pbrLoaded = true;
    syncPbrWithVisuals(currentPlayerVisuals);
  });

  playerVisualListeners.add(syncPbrWithVisuals);

  const observer = scene.onBeforeRenderObservable.add(() => {
    if (scene.isDisposed || !pbrPlane.isVisible) return;
    pbrPlane.position.y = fallbackPlane.position.y;
    pbrPlane.scaling.x = fallbackPlane.scaling.x < 0 ? -1 : 1;
  });

  scene.onDisposeObservable.add(() => {
    playerVisualListeners.delete(syncPbrWithVisuals);
  });

  scene.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(observer);
    pbrPlane.dispose(false, true);
  });

  return pbrPlane;
}

function attachModularUpgradeIfAvailable(
  scene: Scene,
  name: string,
  root: TransformNode,
  fallbackPlane: Mesh,
  manifestUrl: string,
  pbrCutoutBaseUrl?: string
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;

  let disposed = false;
  let modularRig: ModularCharacterRig | null = null;
  let pbrCard: Mesh | null = null;

  scene.onDisposeObservable.add(() => {
    disposed = true;
    modularRig?.dispose();
    modularRig = null;
    pbrCard = null;
  });

  void fetch(manifestUrl)
    .then(async (res) => {
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) return null;
      return (await res.json()) as ModularAssetManifest;
    })
    .then((manifest) => {
      if (disposed || scene.isDisposed) return;

      if (!manifest) {
        if (pbrCutoutBaseUrl) {
          pbrCard = attachPbrCutoutFallback(
            scene,
            name,
            root,
            fallbackPlane,
            pbrCutoutBaseUrl
          );
        }
        return;
      }

      const base = manifest.baseUrl.replace(/\/$/, '');
      const loadTex = (file?: string) =>
        file ? new Texture(`${base}/${file}`, scene) : undefined;

      const bodyAlbedo = loadTex(manifest.body.albedo);
      const headAlbedo = loadTex(manifest.head.albedo);
      if (!bodyAlbedo || !headAlbedo) return;

      modularRig = createModularCharacterRig(scene, {
        name: `${name}_modular`,
        body: {
          albedo: bodyAlbedo,
          normal: loadTex(manifest.body.normal),
          orm: loadTex(manifest.body.orm),
        },
        layout: manifest.body.layout,
        head: {
          albedo: headAlbedo,
          normal: loadTex(manifest.head.normal),
          orm: loadTex(manifest.head.orm),
        },
        headSize: manifest.head.size,
        baseNeckPosition: manifest.head.baseNeckPosition,
        accessory: manifest.accessory
          ? {
              maps: {
                albedo: new Texture(`${base}/${manifest.accessory.albedo}`, scene),
                normal: loadTex(manifest.accessory.normal),
                orm: loadTex(manifest.accessory.orm),
              },
              width: manifest.accessory.size.width,
              height: manifest.accessory.size.height,
              offsetFromHead: manifest.accessory.offsetFromHead,
              spring: manifest.accessory.spring,
            }
          : undefined,
      });

      modularRig.root.parent = root;
      modularRig.shadow.isVisible = false;
      fallbackPlane.isVisible = false;
      if (pbrCard) pbrCard.isVisible = false;

      let prevX = root.position.x;
      let prevZ = root.position.z;
      let elapsed = 0;

      scene.onBeforeRenderObservable.add(() => {
        if (!modularRig || disposed) return;
        const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05);
        elapsed += dt;
        const dx = root.position.x - prevX;
        const dz = root.position.z - prevZ;
        prevX = root.position.x;
        prevZ = root.position.z;

        const moving = Math.hypot(dx, dz) > 0.0008;
        const facing: -1 | 1 = fallbackPlane.scaling.x < 0 ? -1 : 1;
        modularRig.setFacing(facing);

        // Gentle 1947 Cairo breeze on spring-driven accessories
        const breezeX = Math.sin(elapsed * 1.9) * 0.45;
        modularRig.update(dt, moving ? 'walk' : 'idle', breezeX);
      });
    })
    .catch(() => {
      if (!disposed && !scene.isDisposed && pbrCutoutBaseUrl) {
        pbrCard = attachPbrCutoutFallback(
          scene,
          name,
          root,
          fallbackPlane,
          pbrCutoutBaseUrl
        );
      }
    });
}

function drawCharacterTexture(
  scene: Scene,
  name: string,
  variant: CharacterSpriteVariant
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 384 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 256, 384);

  if (variant === 'player') {
    drawPlayerCanvas(ctx, currentPlayerVisuals);
  } else if (variant === 'bawab') {
    // Amm Hassan (Doorman) in warm galabeya, dark vest & wrapped turban
    ctx.fillStyle = '#c8b89b';
    ctx.beginPath();
    ctx.moveTo(86, 124);
    ctx.lineTo(170, 124);
    ctx.lineTo(182, 356);
    ctx.lineTo(74, 356);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3f352e';
    ctx.fillRect(88, 124, 80, 94);

    ctx.fillStyle = '#c9976f';
    ctx.beginPath();
    ctx.arc(128, 92, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b2420';
    ctx.fillRect(116, 87, 6, 5);
    ctx.fillRect(134, 87, 6, 5);
    ctx.fillStyle = '#e5e0d8';
    ctx.fillRect(112, 102, 32, 6);

    ctx.fillStyle = '#efe8da';
    ctx.beginPath();
    ctx.ellipse(128, 60, 34, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b1e24';
    ctx.fillRect(114, 46, 28, 10);
  } else if (variant === 'abdo') {
    // Moallem Abdo — 1947 Hara Sha'biya ahwa proprietor with striped galabeya & apron
    ctx.fillStyle = '#5c4d3c';
    ctx.beginPath();
    ctx.moveTo(82, 124);
    ctx.lineTo(174, 124);
    ctx.lineTo(186, 356);
    ctx.lineTo(70, 356);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ece4d4';
    ctx.fillRect(96, 178, 64, 134);

    ctx.fillStyle = '#c79a43';
    ctx.beginPath();
    ctx.ellipse(180, 194, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c9936a';
    ctx.beginPath();
    ctx.arc(128, 92, 29, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#261e1a';
    ctx.fillRect(116, 86, 6, 5);
    ctx.fillRect(134, 86, 6, 5);
    ctx.fillRect(108, 101, 40, 7);

    ctx.fillStyle = '#f3ece0';
    ctx.beginPath();
    ctx.arc(128, 66, 26, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'umm_ibrahim') {
    // Umm Ibrahim — warm Hara Sha'biya neighbor in traditional 1940s melaya wrap
    ctx.fillStyle = '#282524';
    ctx.beginPath();
    ctx.moveTo(80, 120);
    ctx.lineTo(176, 120);
    ctx.lineTo(188, 356);
    ctx.lineTo(68, 356);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8b3a2e';
    ctx.fillRect(102, 122, 52, 86);

    ctx.fillStyle = '#332d2a';
    ctx.beginPath();
    ctx.arc(128, 88, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d7aa84';
    ctx.beginPath();
    ctx.arc(128, 94, 23, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#241c18';
    ctx.fillRect(118, 90, 5, 5);
    ctx.fillRect(134, 90, 5, 5);
    ctx.strokeStyle = '#7a3b34';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 102, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (variant === 'amina') {
    // Madame Amina — warm 1940s Cairo matriarch with burgundy shawl & cream dress
    ctx.fillStyle = '#dfd3be';
    ctx.beginPath();
    ctx.moveTo(84, 134);
    ctx.lineTo(172, 134);
    ctx.lineTo(186, 354);
    ctx.lineTo(70, 354);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#73292d';
    ctx.beginPath();
    ctx.moveTo(80, 126);
    ctx.lineTo(176, 126);
    ctx.lineTo(166, 214);
    ctx.lineTo(90, 214);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5e5650';
    ctx.beginPath();
    ctx.arc(128, 86, 33, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ddb38f';
    ctx.beginPath();
    ctx.arc(128, 94, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#28201b';
    ctx.fillRect(117, 90, 5, 5);
    ctx.fillRect(134, 90, 5, 5);
    ctx.strokeStyle = '#7a3b34';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 102, 9, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = '#261d18';
    ctx.beginPath();
    ctx.ellipse(110, 358, 15, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(146, 358, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Nadia — 1947 modern Cairo young woman in tailored teal-navy midi coat & book
    ctx.fillStyle = '#284952';
    ctx.beginPath();
    ctx.moveTo(92, 130);
    ctx.lineTo(164, 130);
    ctx.lineTo(178, 322);
    ctx.lineTo(78, 322);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f2eadb';
    ctx.beginPath();
    ctx.moveTo(106, 128);
    ctx.lineTo(150, 128);
    ctx.lineTo(128, 162);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b2c32';
    ctx.fillRect(92, 206, 72, 10);

    ctx.fillStyle = '#cfa37e';
    ctx.fillRect(108, 322, 14, 34);
    ctx.fillRect(134, 322, 14, 34);
    ctx.fillStyle = '#1f1916';
    ctx.beginPath();
    ctx.ellipse(115, 358, 14, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(141, 358, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7e2f2b';
    ctx.fillRect(148, 198, 22, 32);

    ctx.fillStyle = '#231b17';
    ctx.beginPath();
    ctx.arc(128, 86, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(96, 86, 64, 34);

    ctx.fillStyle = '#e5be9b';
    ctx.beginPath();
    ctx.arc(128, 94, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#201814';
    ctx.fillRect(118, 90, 5, 5);
    ctx.fillRect(133, 90, 5, 5);
    ctx.strokeStyle = '#8b2f35';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 102, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/**
 * Creates a grounded 2D character standing in the 3D world with a soft contact shadow
 * and scene-reactive lighting. For the player, automatically upgrades to the Method A/1
 * Modular Paper-Doll PBR Rig if /assets/characters/protagonist/manifest.json is present.
 */
export function createGrounded2DCharacter(
  scene: Scene,
  name: string,
  variant: CharacterSpriteVariant
): Character2DRig {
  const root = new TransformNode(`${name}_root`, scene);

  const plane = MeshBuilder.CreatePlane(
    `${name}_sprite`,
    { width: 1.15, height: 1.72 },
    scene
  );
  plane.position.y = 0.86;
  plane.parent = root;

  const mat = new StandardMaterial(`${name}_mat`, scene);
  const tex = drawCharacterTexture(scene, `${name}_tex`, variant);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.specularColor = new Color3(0.05, 0.05, 0.05);
  mat.emissiveColor = new Color3(0.12, 0.11, 0.1);
  mat.backFaceCulling = false;
  plane.material = mat;

  const shadow = MeshBuilder.CreateDisc(
    `${name}_shadow`,
    { radius: 0.44, tessellation: 24 },
    scene
  );
  shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.parent = root;

  const shadowMat = new StandardMaterial(`${name}_shadow_mat`, scene);
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.alpha = 0.42;
  shadow.material = shadowMat;

  if (variant === 'player') {
    const overlayPlane = MeshBuilder.CreatePlane(
      `${name}_cosmetic_overlay`,
      { width: 1.15, height: 1.72 },
      scene
    );
    overlayPlane.position.y = plane.position.y;
    overlayPlane.position.z = -0.015;
    overlayPlane.parent = root;

    const overlayTex = new DynamicTexture(
      `${name}_cosmetic_tex`,
      { width: 256, height: 384 },
      scene,
      true
    );
    const overlayMat = new StandardMaterial(`${name}_cosmetic_mat`, scene);
    overlayMat.diffuseTexture = overlayTex;
    overlayMat.useAlphaFromDiffuseTexture = true;
    overlayMat.specularColor = new Color3(0.08, 0.08, 0.08);
    overlayMat.emissiveColor = new Color3(0.14, 0.13, 0.12);
    overlayMat.backFaceCulling = false;
    overlayPlane.material = overlayMat;

    const applyVisualsToPlayer = (visuals: ResolvedPlayerVisuals) => {
      if (scene.isDisposed) return;
      const baseCtx = tex.getContext() as unknown as CanvasRenderingContext2D;
      drawPlayerCanvas(baseCtx, visuals);
      tex.hasAlpha = true;
      tex.update();

      const ovCtx = overlayTex.getContext() as unknown as CanvasRenderingContext2D;
      drawPlayerCosmeticOverlayCanvas(ovCtx, visuals);
      overlayTex.hasAlpha = true;
      overlayTex.update();
      overlayPlane.isVisible = visuals.bodyStyle !== 'baladi_galabeya';
    };

    applyVisualsToPlayer(currentPlayerVisuals);
    playerVisualListeners.add(applyVisualsToPlayer);

    const overlayObserver = scene.onBeforeRenderObservable.add(() => {
      if (scene.isDisposed) return;
      overlayPlane.position.y = plane.position.y;
      overlayPlane.scaling.x = plane.scaling.x < 0 ? -1 : 1;
    });

    scene.onDisposeObservable.add(() => {
      playerVisualListeners.delete(applyVisualsToPlayer);
      scene.onBeforeRenderObservable.remove(overlayObserver);
      overlayPlane.dispose(false, true);
    });

    attachModularUpgradeIfAvailable(
      scene,
      name,
      root,
      plane,
      '/assets/characters/protagonist/manifest.json',
      '/assets/characters/protagonist/protagonist'
    );
  }

  return { root, billboard: plane, shadow };
}
