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
import type { ProactivePrompt } from '../../sim/proactiveInitiation';
import type {
  InteractableId,
  NpcId,
  NpcLiveRuntimeState,
  Point2D,
  TimeSlot,
} from '../../sim/types';
import { attachStaircaseDioramaAccents } from '../dioramaAccents';
import { APARTMENT_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';
import {
  createSceneNpcSpawner,
  resolveSceneNpcInteractableFromMesh,
} from '../sceneNpcSpawner';
import {
  createVintageTileTexture,
  createWarmPlasterTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface StaircaseCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  getPendingProactivePrompt?: () => ProactivePrompt | null;
  onProactiveArrived?: (npcId: NpcId, position: Point2D) => void;
  getNpcRuntimeStates?: () => Record<NpcId, NpcLiveRuntimeState>;
  isOverlayOpen: () => boolean;
  isSimulationPaused?: () => boolean;
  getConversingSpeakerId?: () => string | null;
}

const STAIR_MIN_X = -3.4;
const STAIR_MAX_X = 3.3;
const LANDING_Z = 0.35;

function resolveStaircaseInteractableFromMesh(meshName: string): InteractableId | null {
  const npcId = resolveSceneNpcInteractableFromMesh(meshName);
  if (npcId) return npcId;
  if (meshName.startsWith('staircase_street_door')) return 'staircase_street_door';
  if (meshName.startsWith('staircase_safiya_door')) return 'staircase_safiya_door';
  if (meshName.startsWith('staircase_farid_door')) return 'staircase_farid_door';
  if (meshName.startsWith('staircase_layla_door')) return 'staircase_layla_door';
  if (meshName.startsWith('staircase_apt_door')) return 'staircase_apt_door';
  return null;
}

/**
 * 1947 Cairo Building Staircase Hub (Sectional Dollhouse / Landing Perspective).
 * Connects the neighborhood street (left) to your second-floor flat (right),
 * hosting schedule-driven neighbor encounters from the ContentRegistry.
 */
export function createStaircaseScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: StaircaseCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  let currentDay = 1;
  let currentMinuteOfDay: number | undefined;
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  // Telephoto Perspective Camera (FOV ~25 deg) framing the full landing & steps
  const camera = new FreeCamera('stairCam', new Vector3(0, 2.35, -12.6), scene);
  camera.fov = 0.43;
  camera.setTarget(new Vector3(0, 1.55, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('stairHemi', new Vector3(0, 1, -0.2), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const sconceLightLeft = new PointLight('sconceL', new Vector3(-2.0, 2.9, 1.1), scene);
  sconceLightLeft.diffuse = new Color3(1.0, 0.84, 0.56);
  sconceLightLeft.intensity = Math.max(0.45, startProfile.roomLampIntensity);
  sconceLightLeft.range = 9;

  const sconceLightRight = new PointLight('sconceR', new Vector3(2.0, 2.9, 1.1), scene);
  sconceLightRight.diffuse = new Color3(1.0, 0.84, 0.56);
  sconceLightRight.intensity = Math.max(0.45, startProfile.roomLampIntensity);
  sconceLightRight.range = 9;

  const wallMat = new StandardMaterial('stairWallMat', scene);
  wallMat.diffuseTexture = createWarmPlasterTexture(
    scene,
    'stairWallPlaster',
    '#ded1bc'
  );
  wallMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const woodMat = new StandardMaterial('stairWoodMat', scene);
  woodMat.diffuseColor = new Color3(0.32, 0.21, 0.14);

  const ironMat = new StandardMaterial('stairIronMat', scene);
  ironMat.diffuseColor = new Color3(0.16, 0.16, 0.18);

  const brassMat = new StandardMaterial('stairBrassMat', scene);
  brassMat.diffuseColor = new Color3(0.84, 0.68, 0.34);

  const winMat = new StandardMaterial('stairWinMat', scene);
  winMat.emissiveColor = startProfile.windowEmissive.clone();

  const floor = MeshBuilder.CreateBox(
    'stairFloor',
    { width: 9.0, height: 0.2, depth: 3.4 },
    scene
  );
  floor.position = new Vector3(0, -0.1, 0.6);
  const floorMat = new StandardMaterial('stairFloorMat', scene);
  floorMat.diffuseTexture = createVintageTileTexture(
    scene,
    'stairMarbleTiles',
    '#e2d9c8',
    '#524b43'
  );
  floorMat.specularColor = new Color3(0.18, 0.18, 0.18);
  floor.material = floorMat;

  const backWall = MeshBuilder.CreateBox(
    'stairBackWall',
    { width: 9.2, height: 4.4, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 2.1, 2.25);
  backWall.material = wallMat;

  // Wainscoting dark timber paneling
  const wainscot = MeshBuilder.CreateBox(
    'stairWainscot',
    { width: 9.1, height: 1.05, depth: 0.24 },
    scene
  );
  wainscot.position = new Vector3(0, 0.52, 2.2);
  wainscot.material = woodMat;

  // Arched Stairwell Window in the Center
  const stairWindow = MeshBuilder.CreateBox(
    'stairWindow',
    { width: 1.5, height: 2.0, depth: 0.12 },
    scene
  );
  stairWindow.position = new Vector3(0.15, 2.25, 2.15);
  stairWindow.material = winMat;

  // Phase 9 (T-39): Louvered stairwell window trim & vintage tram schedule plaque
  attachStaircaseDioramaAccents(scene);

  // Decorative 1947 Cairo Marble Steps & Wrought-Iron Banister in background
  for (let i = 0; i < 6; i++) {
    const step = MeshBuilder.CreateBox(
      `stairStep_${i}`,
      { width: 0.52, height: 0.22 * (i + 1), depth: 0.65 },
      scene
    );
    step.position = new Vector3(0.4 + i * 0.44, 0.11 * (i + 1), 1.65);
    step.material = wallMat;

    const post = MeshBuilder.CreateCylinder(
      `baluster_${i}`,
      { diameter: 0.05, height: 0.9 },
      scene
    );
    post.position = new Vector3(0.4 + i * 0.44, 0.22 * (i + 1) + 0.45, 1.35);
    post.material = ironMat;
  }

  // Potted landing palm near the 1st-floor landing
  const potMat = new StandardMaterial('potMat', scene);
  potMat.diffuseColor = new Color3(0.58, 0.31, 0.2);
  const leafMat = new StandardMaterial('leafMat', scene);
  leafMat.diffuseColor = new Color3(0.24, 0.44, 0.28);

  const pot = MeshBuilder.CreateCylinder(
    'landingPot',
    { diameterTop: 0.42, diameterBottom: 0.28, height: 0.46 },
    scene
  );
  pot.position = new Vector3(-1.75, 0.23, 1.55);
  pot.material = potMat;

  const plantCrown = MeshBuilder.CreateSphere(
    'landingPalm',
    { diameter: 0.72 },
    scene
  );
  plantCrown.position = new Vector3(-1.75, 0.82, 1.55);
  plantCrown.material = leafMat;

  // Left Door: Exit down to Neighborhood Street
  const streetDoor = MeshBuilder.CreateBox(
    'staircase_street_door',
    { width: 1.45, height: 2.55, depth: 0.22 },
    scene
  );
  streetDoor.position = new Vector3(-3.35, 1.28, 2.05);
  streetDoor.material = woodMat;

  const streetDoorGlass = MeshBuilder.CreateBox(
    'staircase_street_door_glass',
    { width: 0.9, height: 1.15, depth: 0.25 },
    scene
  );
  streetDoorGlass.position = new Vector3(-3.35, 1.72, 2.04);
  streetDoorGlass.material = winMat;

  // Neighbor Flat Doors along the Landing (Safiya Hanem, Farid Shawky, Layla Mansour)
  const neighborDoors: ReadonlyArray<{ id: string; x: number }> = [
    { id: 'staircase_safiya_door', x: -1.5 },
    { id: 'staircase_farid_door', x: 0.0 },
    { id: 'staircase_layla_door', x: 1.5 },
  ];
  neighborDoors.forEach((nd) => {
    const door = MeshBuilder.CreateBox(
      nd.id,
      { width: 1.05, height: 2.32, depth: 0.18 },
      scene
    );
    door.position = new Vector3(nd.x, 1.16, 2.12);
    door.material = woodMat;

    const plaque = MeshBuilder.CreateBox(
      `${nd.id}_plaque`,
      { width: 0.34, height: 0.14, depth: 0.22 },
      scene
    );
    plaque.position = new Vector3(nd.x, 1.78, 2.11);
    plaque.material = brassMat;
  });

  // Right Door: Second-Floor Apartment Entrance (with brass plaque)
  const aptDoor = MeshBuilder.CreateBox(
    'staircase_apt_door',
    { width: 1.45, height: 2.55, depth: 0.22 },
    scene
  );
  aptDoor.position = new Vector3(3.15, 1.28, 2.05);
  aptDoor.material = woodMat;

  const aptPlaque = MeshBuilder.CreateBox(
    'staircase_apt_door_plaque',
    { width: 0.42, height: 0.18, depth: 0.26 },
    scene
  );
  aptPlaque.position = new Vector3(3.15, 1.85, 2.04);
  aptPlaque.material = brassMat;

  // Player 2D Sprite
  const player = createGrounded2DCharacter(scene, 'stair_player', 'player');
  player.root.position = new Vector3(
    Math.max(STAIR_MIN_X, Math.min(STAIR_MAX_X, initialPosition.x)),
    0,
    LANDING_Z
  );

  // Schedule-driven Staircase Neighbors (100% Data-Driven from ContentRegistry)
  const npcSpawner = createSceneNpcSpawner(scene, 'staircase', initialTimeSlot);

  let keyboardDir = 0;
  let mobileDir = 0;
  let targetX: number | null = null;
  let pendingInteractableId: InteractableId | null = null;
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  let lastReportedTargetsSig = '';

  const computeNearbyTargets = (pos: Point2D): NearbyInteractionTarget[] =>
    rankNearbyInteractionTargets({
      location: 'staircase',
      playerPosition: pos,
      timeSlot: targetSlot,
      day: currentDay,
      minuteOfDay: currentMinuteOfDay,
      liveNpcPositions: npcSpawner.getAllLiveNpcPositions(),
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
    const targets = computeNearbyTargets(pos);
    const chosen = targets[slotIndex];
    if (chosen && chosen.kind === 'interactable') {
      pendingInteractableId = null;
      targetX = null;
      callbacks.onInteract(chosen.id, pos);
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    if (callbacks.isOverlayOpen()) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;

    const picked: Mesh = pick.pickedMesh as Mesh;
    const interactableId = resolveStaircaseInteractableFromMesh(picked.name);
    if (interactableId) {
      const target = getInteractableById(
        interactableId,
        undefined,
        targetSlot,
        currentDay,
        currentMinuteOfDay
      );
      if (!target || target.location !== 'staircase') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(interactableId, pos);
      } else {
        pendingInteractableId = interactableId;
        targetX = Math.max(STAIR_MIN_X, Math.min(STAIR_MAX_X, target.position.x));
      }
      return;
    }

    if (picked.name === 'stairFloor' && pick.pickedPoint) {
      pendingInteractableId = null;
      targetX = Math.max(STAIR_MIN_X, Math.min(STAIR_MAX_X, pick.pickedPoint.x));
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
    const sconceTarget = Math.max(0.45, p.roomLampIntensity);
    sconceLightLeft.intensity += (sconceTarget - sconceLightLeft.intensity) * lf;
    sconceLightRight.intensity += (sconceTarget - sconceLightRight.intensity) * lf;
    Color3.LerpToRef(winMat.emissiveColor, p.windowEmissive, lf, winMat.emissiveColor);

    const blocked = callbacks.isOverlayOpen();
    keyboardDir = 0;
    if (!blocked) {
      if (keys.has('a') || keys.has('arrowleft')) keyboardDir -= 1;
      if (keys.has('d') || keys.has('arrowright')) keyboardDir += 1;
    } else {
      keys.clear();
      mobileDir = 0;
      targetX = null;
      pendingInteractableId = null;
    }

    const activeDir = blocked ? 0 : keyboardDir !== 0 ? keyboardDir : mobileDir;
    let moved = false;

    if (activeDir !== 0) {
      targetX = null;
      pendingInteractableId = null;
      player.root.position.x = Math.max(
        STAIR_MIN_X,
        Math.min(STAIR_MAX_X, player.root.position.x + activeDir * 3.2 * dt)
      );
      player.billboard.scaling.x = activeDir < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetX !== null) {
      const diff = targetX - player.root.position.x;
      if (Math.abs(diff) > 0.12) {
        const dir = Math.sign(diff);
        player.root.position.x += dir * Math.min(Math.abs(diff), 3.2 * dt);
        player.billboard.scaling.x = dir < 0 ? -1 : 1;
        moved = true;
      } else {
        targetX = null;
      }
    }

    if (moved) {
      walkPhase += dt * 11;
      player.billboard.position.y = 0.86 + Math.abs(Math.sin(walkPhase)) * 0.05;
    } else {
      player.billboard.position.y = 0.86;
    }

    const currentPos = getPlayerPos();
    const simPaused = callbacks.isSimulationPaused?.() ?? blocked;
    const conversingSpeakerId = callbacks.getConversingSpeakerId?.() ?? null;
    const pendingPrompt = blocked
      ? null
      : (callbacks.getPendingProactivePrompt?.() ?? null);

    npcSpawner.updateAutonomousMovement(
      dt,
      callbacks.getNpcRuntimeStates?.() ?? {},
      simPaused,
      pendingPrompt?.approachState === 'approaching' ? pendingPrompt.npcId : null,
      conversingSpeakerId,
      currentPos
    );

    if (!blocked) {
      npcSpawner.updateApproach(
        dt,
        currentPos,
        pendingPrompt,
        callbacks.onProactiveArrived
      );
    }

    if (!blocked && pendingInteractableId) {
      const pendingTarget = getInteractableById(
        pendingInteractableId,
        undefined,
        targetSlot,
        currentDay,
        currentMinuteOfDay
      );
      if (
        pendingTarget &&
        pendingTarget.location === 'staircase' &&
        isWithinInteractionRange(currentPos, pendingTarget)
      ) {
        const idToTrigger = pendingInteractableId;
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(idToTrigger, currentPos);
      }
    }

    const nextTargets = blocked ? [] : computeNearbyTargets(currentPos);
    const nextSig = getNearbyTargetsSignature(nextTargets);
    if (nextSig !== lastReportedTargetsSig) {
      lastReportedTargetsSig = nextSig;
      if (callbacks.onNearbyTargetsChange) {
        callbacks.onNearbyTargetsChange(nextTargets, currentPos);
      } else {
        const primaryId =
          nextTargets.find((t) => t.kind === 'interactable')?.id ?? null;
        callbacks.onNearbyChange(primaryId, currentPos);
      }
    }
  });

  return {
    scene,
    setVisualMode: (mono) => monoCtrl.setEnabled(mono),
    setTimeSlot: (slot) => {
      targetSlot = slot;
      npcSpawner.sync(slot, currentDay, currentMinuteOfDay);
    },
    setClock: (day, minuteOfDay, slot) => {
      targetSlot = slot;
      currentDay = day;
      currentMinuteOfDay = minuteOfDay;
      npcSpawner.sync(slot, day, minuteOfDay);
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
