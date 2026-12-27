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
import { attachHaraRoomDioramaAccents } from '../dioramaAccents';
import { APARTMENT_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';
import {
  createSidewalkFlagstoneTexture,
  createWarmPlasterTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface HaraRoomCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  isOverlayOpen: () => boolean;
}

const ROOM_MIN_X = -2.6;
const ROOM_MAX_X = 2.4;
const ROOM_MIN_Z = -1.2;
const ROOM_MAX_Z = 1.6;

function resolveHaraRoomInteractable(meshName: string): InteractableId | null {
  if (meshName.startsWith('hara_exit_door')) return 'hara_exit_door';
  if (meshName.startsWith('hara_bed')) return 'hara_bed';
  if (meshName.startsWith('hara_newspaper_crate')) return 'hara_newspaper_crate';
  return null;
}

/**
 * Tier 1 / Act 1 Humble Rooftop Room (Front-Facing 3/4 Perspective).
 * Simple iron bed, wooden countryside suitcase, crate with morning paper, warm hanging bulb.
 */
export function createHaraRoomScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: HaraRoomCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  const camera = new FreeCamera('haraRoomCam', new Vector3(0, 4.4, -10.8), scene);
  camera.fov = 0.43;
  camera.setTarget(new Vector3(0, 0.9, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('haraRoomHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const bulbLight = new PointLight('haraRoomBulb', new Vector3(0, 2.9, 0.4), scene);
  bulbLight.diffuse = new Color3(1.0, 0.85, 0.56);
  bulbLight.intensity = Math.max(0.55, startProfile.roomLampIntensity);
  bulbLight.range = 8;

  const floorMat = new StandardMaterial('haraFloorMat', scene);
  floorMat.diffuseTexture = createSidewalkFlagstoneTexture(
    scene,
    'haraRoomFloorTex'
  );
  floorMat.specularColor = new Color3(0.08, 0.08, 0.08);

  const wallMat = new StandardMaterial('haraWallMat', scene);
  wallMat.diffuseTexture = createWarmPlasterTexture(
    scene,
    'haraRoomWallPlaster',
    '#d4c1a0'
  );
  wallMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const woodMat = new StandardMaterial('haraWoodMat', scene);
  woodMat.diffuseColor = new Color3(0.35, 0.23, 0.14);

  const linenMat = new StandardMaterial('haraLinenMat', scene);
  linenMat.diffuseColor = new Color3(0.84, 0.8, 0.72);

  const floor = MeshBuilder.CreateBox(
    'haraRoomFloor',
    { width: 6.4, height: 0.2, depth: 4.2 },
    scene
  );
  floor.position = new Vector3(0, -0.1, 0.3);
  floor.material = floorMat;

  const backWall = MeshBuilder.CreateBox(
    'haraBackWall',
    { width: 6.4, height: 3.6, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 1.7, 2.3);
  backWall.material = wallMat;

  // Phase 9 (T-39): Rooftop shuttered window & vintage cinema print
  attachHaraRoomDioramaAccents(scene);

  // Exit door to Hara Alley
  const exitDoor = MeshBuilder.CreateBox(
    'hara_exit_door',
    { width: 1.15, height: 2.25, depth: 0.2 },
    scene
  );
  exitDoor.position = new Vector3(-2.6, 1.12, -0.6);
  exitDoor.rotation.y = Math.PI / 2;
  exitDoor.material = woodMat;

  // Humble Iron Bed
  const bed = MeshBuilder.CreateBox(
    'hara_bed',
    { width: 1.5, height: 0.52, depth: 1.9 },
    scene
  );
  bed.position = new Vector3(1.6, 0.26, 1.0);
  bed.material = linenMat;

  // Countryside Wooden Suitcase beside bed
  const suitcase = MeshBuilder.CreateBox(
    'countrysideSuitcase',
    { width: 0.72, height: 0.34, depth: 0.45 },
    scene
  );
  suitcase.position = new Vector3(0.55, 0.17, 1.45);
  suitcase.material = woodMat;

  // Crate with folded morning paper
  const crate = MeshBuilder.CreateBox(
    'hara_newspaper_crate',
    { width: 0.85, height: 0.62, depth: 0.65 },
    scene
  );
  crate.position = new Vector3(-1.6, 0.31, 1.4);
  crate.material = woodMat;

  const player = createGrounded2DCharacter(scene, 'hara_room_player', 'player');
  player.root.position = new Vector3(
    Math.max(ROOM_MIN_X, Math.min(ROOM_MAX_X, initialPosition.x)),
    0,
    Math.max(ROOM_MIN_Z, Math.min(ROOM_MAX_Z, initialPosition.z))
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
      location: 'hara_room',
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
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
  };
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
    const interactableId = resolveHaraRoomInteractable(picked.name);
    if (interactableId) {
      const target = getInteractableById(interactableId, undefined, targetSlot);
      if (!target || target.location !== 'hara_room') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetPos = null;
        callbacks.onInteract(interactableId, pos);
      } else {
        pendingInteractableId = interactableId;
        targetPos = {
          x: Math.max(ROOM_MIN_X, Math.min(ROOM_MAX_X, target.position.x)),
          z: Math.max(ROOM_MIN_Z, Math.min(ROOM_MAX_Z, target.position.z)),
        };
      }
      return;
    }

    if (picked.name === 'haraRoomFloor' && pick.pickedPoint) {
      pendingInteractableId = null;
      targetPos = {
        x: Math.max(ROOM_MIN_X, Math.min(ROOM_MAX_X, pick.pickedPoint.x)),
        z: Math.max(ROOM_MIN_Z, Math.min(ROOM_MAX_Z, pick.pickedPoint.z)),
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
    bulbLight.intensity += (Math.max(0.55, p.roomLampIntensity) - bulbLight.intensity) * lf;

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
        ROOM_MIN_X,
        Math.min(ROOM_MAX_X, player.root.position.x + dirX * 2.8 * dt)
      );
      player.root.position.z = Math.max(
        ROOM_MIN_Z,
        Math.min(ROOM_MAX_Z, player.root.position.z + dirZ * 2.8 * dt)
      );
      if (dirX !== 0) player.billboard.scaling.x = dirX < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetPos) {
      const dx = targetPos.x - player.root.position.x;
      const dz = targetPos.z - player.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        const step = Math.min(dist, 2.8 * dt);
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
        pendingTarget.location === 'hara_room' &&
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
