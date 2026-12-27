import {
  Color3,
  Engine,
  FreeCamera,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PointerEventTypes,
  PointLight,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import {
  getInteractableById,
  getNearbyTargetsSignature,
  isWithinInteractionRange,
  rankNearbyInteractionTargets,
  type NearbyInteractionTarget,
} from '../../sim/interactions';
import type { InteractableId, Point2D, TimeSlot } from '../../sim/types';
import { attachVillaSalonDioramaAccents } from '../dioramaAccents';
import { APARTMENT_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';
import {
  createVintageTileTexture,
  createWarmPlasterTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface VillaSalonCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  isOverlayOpen: () => boolean;
}

const SALON_MIN_X = -3.1;
const SALON_MAX_X = 3.1;
const SALON_MIN_Z = -1.4;
const SALON_MAX_Z = 1.8;

function resolveVillaSalonInteractable(meshName: string): InteractableId | null {
  if (meshName.startsWith('villa_exit_door')) return 'villa_exit_door';
  if (meshName.startsWith('villa_bed')) return 'villa_bed';
  if (meshName.startsWith('villa_newspaper_desk')) return 'villa_newspaper_desk';
  return null;
}

/**
 * Tier 3 / Act 3 Interior: Grand 1947 Garden City / Zamalek Villa Salon.
 * Front-Facing 3/4 view with vintage Cairo diamond floor tiles, chandelier warmth,
 * mahogany newspaper desk, and grand bed alcove.
 */
export function createVillaSalonScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: VillaSalonCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  const camera = new FreeCamera('villaSalonCam', new Vector3(0, 4.9, -11.6), scene);
  camera.fov = 0.43;
  camera.setTarget(new Vector3(0, 1.0, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('villaSalonHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const chandelier = new PointLight('villaChandelier', new Vector3(0, 3.5, 0.3), scene);
  chandelier.diffuse = new Color3(1.0, 0.88, 0.64);
  chandelier.intensity = Math.max(0.75, startProfile.roomLampIntensity);
  chandelier.range = 11;

  const floorMat = new StandardMaterial('villaTileFloorMat', scene);
  floorMat.diffuseTexture = createVintageTileTexture(
    scene,
    'villaSalonTiles',
    '#e4dac8',
    '#2f494e'
  );

  const wallMat = new StandardMaterial('villaWallMat', scene);
  wallMat.diffuseTexture = createWarmPlasterTexture(
    scene,
    'villaSalonWallPlaster',
    '#e9decb'
  );
  wallMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const mahoganyMat = new StandardMaterial('villaMahoganyMat', scene);
  mahoganyMat.diffuseColor = new Color3(0.32, 0.16, 0.1);

  const velvetMat = new StandardMaterial('villaVelvetMat', scene);
  velvetMat.diffuseColor = new Color3(0.56, 0.18, 0.2);

  const floor = MeshBuilder.CreateBox(
    'villaSalonFloor',
    { width: 8.4, height: 0.2, depth: 5.0 },
    scene
  );
  floor.position = new Vector3(0, -0.1, 0.4);
  floor.material = floorMat;

  const backWall = MeshBuilder.CreateBox(
    'villaBackWall',
    { width: 8.4, height: 4.2, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 2.0, 2.8);
  backWall.material = wallMat;

  // Phase 9 (T-39): Shuttered French window & framed Art Deco salon paintings
  attachVillaSalonDioramaAccents(scene);

  const exitDoor = MeshBuilder.CreateBox(
    'villa_exit_door',
    { width: 1.3, height: 2.5, depth: 0.22 },
    scene
  );
  exitDoor.position = new Vector3(-2.9, 1.25, -0.8);
  exitDoor.rotation.y = Math.PI / 2;
  exitDoor.material = mahoganyMat;

  const desk = MeshBuilder.CreateBox(
    'villa_newspaper_desk',
    { width: 1.4, height: 0.82, depth: 0.85 },
    scene
  );
  desk.position = new Vector3(-1.8, 0.41, 1.5);
  desk.material = mahoganyMat;

  const bed = MeshBuilder.CreateBox(
    'villa_bed',
    { width: 1.85, height: 0.65, depth: 2.1 },
    scene
  );
  bed.position = new Vector3(2.0, 0.33, 1.2);
  bed.material = velvetMat;

  const player = createGrounded2DCharacter(scene, 'villa_salon_player', 'player');
  player.root.position = new Vector3(
    Math.max(SALON_MIN_X, Math.min(SALON_MAX_X, initialPosition.x)),
    0,
    Math.max(SALON_MIN_Z, Math.min(SALON_MAX_Z, initialPosition.z))
  );

  let keyboardDirX = 0;
  let keyboardDirZ = 0;
  let mobileDir = 0;
  let targetPos: Point2D | null = null;
  let pendingInteractableId: InteractableId | null = null;
  let lastReportedTargetsSig = '';
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  const computeNearbyTargets = (pos: Point2D): NearbyInteractionTarget[] =>
    rankNearbyInteractionTargets({
      location: 'villa_salon',
      playerPosition: pos,
      timeSlot: targetSlot,
      maxCount: 2,
    });

  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => {
    if (callbacks.isOverlayOpen()) return;
    const lower = e.key.toLowerCase();
    keys.add(lower);
    if (lower === 'e' || e.key === 'Enter') {
      triggerInteract(0);
    } else if (lower === 'f') {
      triggerInteract(1);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function triggerInteract(slotIndex = 0) {
    if (callbacks.isOverlayOpen()) return;
    const pos = getPlayerPos();
    const chosen = computeNearbyTargets(pos)[slotIndex];
    if (chosen && chosen.kind === 'interactable') {
      pendingInteractableId = null;
      targetPos = null;
      callbacks.onInteract(chosen.id, pos);
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    if (callbacks.isOverlayOpen()) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;

    const picked = pick.pickedMesh as Mesh;
    const id = resolveVillaSalonInteractable(picked.name);
    if (id) {
      const target = getInteractableById(id, undefined, targetSlot);
      if (!target || target.location !== 'villa_salon') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetPos = null;
        callbacks.onInteract(id, pos);
      } else {
        pendingInteractableId = id;
        targetPos = {
          x: Math.max(SALON_MIN_X, Math.min(SALON_MAX_X, target.position.x)),
          z: Math.max(SALON_MIN_Z, Math.min(SALON_MAX_Z, target.position.z)),
        };
      }
      return;
    }

    if (picked.name === 'villaSalonFloor' && pick.pickedPoint) {
      pendingInteractableId = null;
      targetPos = {
        x: Math.max(SALON_MIN_X, Math.min(SALON_MAX_X, pick.pickedPoint.x)),
        z: Math.max(SALON_MIN_Z, Math.min(SALON_MAX_Z, pick.pickedPoint.z)),
      };
    }
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    const p = APARTMENT_LIGHTING[targetSlot];
    const lf = Math.min(1, dt * 3.2);
    scene.clearColor.r += (p.clearColor.r - scene.clearColor.r) * lf;
    scene.clearColor.g += (p.clearColor.g - scene.clearColor.g) * lf;
    scene.clearColor.b += (p.clearColor.b - scene.clearColor.b) * lf;
    hemi.intensity += (p.hemiIntensity - hemi.intensity) * lf;
    Color3.LerpToRef(hemi.diffuse, p.hemiDiffuse, lf, hemi.diffuse);
    chandelier.intensity += (Math.max(0.75, p.roomLampIntensity) - chandelier.intensity) * lf;

    const blocked = callbacks.isOverlayOpen();
    keyboardDirX = 0;
    keyboardDirZ = 0;
    if (!blocked) {
      if (keys.has('a') || keys.has('arrowleft')) keyboardDirX -= 1;
      if (keys.has('d') || keys.has('arrowright')) keyboardDirX += 1;
      if (keys.has('w') || keys.has('arrowup')) keyboardDirZ += 1;
      if (keys.has('s') || keys.has('arrowdown')) keyboardDirZ -= 1;
    } else {
      keys.clear();
      mobileDir = 0;
      targetPos = null;
      pendingInteractableId = null;
    }

    const dirX = blocked ? 0 : keyboardDirX !== 0 ? keyboardDirX : mobileDir;
    const dirZ = blocked ? 0 : keyboardDirZ;
    let moved = false;

    if (dirX !== 0 || dirZ !== 0) {
      targetPos = null;
      pendingInteractableId = null;
      player.root.position.x = Math.max(
        SALON_MIN_X,
        Math.min(SALON_MAX_X, player.root.position.x + dirX * 3.0 * dt)
      );
      player.root.position.z = Math.max(
        SALON_MIN_Z,
        Math.min(SALON_MAX_Z, player.root.position.z + dirZ * 3.0 * dt)
      );
      if (dirX !== 0) player.billboard.scaling.x = dirX < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetPos) {
      const dx = targetPos.x - player.root.position.x;
      const dz = targetPos.z - player.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        const step = Math.min(dist, 3.0 * dt);
        player.root.position.x += (dx / dist) * step;
        player.root.position.z += (dz / dist) * step;
        if (Math.abs(dx) > 0.05) player.billboard.scaling.x = dx < 0 ? -1 : 1;
        moved = true;
      } else {
        targetPos = null;
      }
    }

    if (moved) {
      walkPhase += dt * 11;
      player.billboard.position.y = 0.86 + Math.abs(Math.sin(walkPhase)) * 0.05;
    } else {
      player.billboard.position.y = 0.86;
    }

    const currentPos = getPlayerPos();
    if (!blocked && pendingInteractableId) {
      const pendingTarget = getInteractableById(
        pendingInteractableId,
        undefined,
        targetSlot
      );
      if (
        pendingTarget &&
        pendingTarget.location === 'villa_salon' &&
        isWithinInteractionRange(currentPos, pendingTarget)
      ) {
        const idToTrigger = pendingInteractableId;
        pendingInteractableId = null;
        targetPos = null;
        callbacks.onInteract(idToTrigger, currentPos);
      }
    }

    const targets = blocked ? [] : computeNearbyTargets(currentPos);
    const sig = getNearbyTargetsSignature(targets);
    if (sig !== lastReportedTargetsSig) {
      lastReportedTargetsSig = sig;
      if (callbacks.onNearbyTargetsChange) {
        callbacks.onNearbyTargetsChange(targets, currentPos);
      } else {
        const primaryId =
          targets.find((t) => t.kind === 'interactable')?.id ?? null;
        callbacks.onNearbyChange(primaryId, currentPos);
      }
    }
  });

  return {
    scene,
    setVisualMode: (mono) => monoCtrl.setEnabled(mono),
    setTimeSlot: (slot) => {
      targetSlot = slot;
    },
    setInputDirection: (dir) => {
      mobileDir = callbacks.isOverlayOpen() ? 0 : dir;
    },
    triggerInteract,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      scene.dispose();
    },
  };
}
