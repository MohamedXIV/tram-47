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
import type { ActorEntity } from '../../sim/cast';
import type { ProactivePrompt } from '../../sim/proactiveInitiation';
import type {
  InteractableId,
  NpcId,
  NpcLiveRuntimeState,
  Point2D,
  TimeSlot,
} from '../../sim/types';
import { attachVillaGardenDioramaAccents } from '../dioramaAccents';
import { STREET_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import {
  createSceneNpcSpawner,
  resolveSceneNpcInteractableFromMesh,
} from '../sceneNpcSpawner';
import { createGrounded2DCharacter } from '../spriteFactory';
import { createPasserbyManager, resolvePasserbyIdFromMesh } from '../passerbyManager';
import {
  createCairoStoneTexture,
  createSidewalkFlagstoneTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface VillaGardenCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  onInteractPasserby?: (actorId: string, position: Point2D) => void;
  onNearbyPasserbyChange?: (actor: ActorEntity | null, position: Point2D) => void;
  getPendingProactivePrompt?: () => ProactivePrompt | null;
  onProactiveArrived?: (npcId: NpcId, position: Point2D) => void;
  getNpcRuntimeStates?: () => Record<NpcId, NpcLiveRuntimeState>;
  initialDay?: number;
  initialMinuteOfDay?: number;
  isOverlayOpen: () => boolean;
  isSimulationPaused?: () => boolean;
  getConversingSpeakerId?: () => string | null;
}

const GARDEN_MIN_X = -5.6;
const GARDEN_MAX_X = 4.6;
const GARDEN_Z = 0.4;

function resolveVillaGardenInteractable(meshName: string): InteractableId | null {
  const npcId = resolveSceneNpcInteractableFromMesh(meshName);
  if (npcId) return npcId;
  if (meshName.startsWith('villa_bus_stop')) return 'villa_bus_stop';
  if (meshName.startsWith('villa_salon_door')) return 'villa_salon_door';
  return null;
}

/**
 * Tier 3 / Act 3 Exterior: Garden City / Zamalek Classic 1947 Villa Garden.
 * Features limestone villa facade, classical columns, jasmine hedges, and Nile-side serenity.
 */
export function createVillaGardenScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: VillaGardenCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  let targetDay: number = callbacks.initialDay ?? 1;
  let targetMinute: number = callbacks.initialMinuteOfDay ?? 450;
  const startProfile = STREET_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  const camera = new FreeCamera('villaGardenCam', new Vector3(0, 2.7, -14.8), scene);
  camera.fov = 0.42;
  camera.setTarget(new Vector3(0, 1.6, 0.5));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('villaHemi', new Vector3(0, 1, -0.2), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const porchLight = new PointLight('villaPorchLight', new Vector3(2.2, 3.4, 1.2), scene);
  porchLight.diffuse = new Color3(1.0, 0.86, 0.6);
  porchLight.intensity = Math.max(0.6, startProfile.lampIntensity);
  porchLight.range = 12;

  const lawnMat = new StandardMaterial('villaLawnMat', scene);
  lawnMat.diffuseColor = new Color3(0.32, 0.48, 0.31);

  const pathMat = new StandardMaterial('villaPathMat', scene);
  pathMat.diffuseTexture = createSidewalkFlagstoneTexture(
    scene,
    'villaGardenPathTex'
  );
  pathMat.specularColor = new Color3(0.08, 0.08, 0.08);

  const stoneMat = new StandardMaterial('villaStoneMat', scene);
  stoneMat.diffuseTexture = createCairoStoneTexture(scene, 'villaFacadeStone');

  const ironMat = new StandardMaterial('villaIronMat', scene);
  ironMat.diffuseColor = new Color3(0.16, 0.17, 0.19);

  const woodMat = new StandardMaterial('villaWoodMat', scene);
  woodMat.diffuseColor = new Color3(0.34, 0.21, 0.13);

  const ground = MeshBuilder.CreateBox(
    'villaGround',
    { width: 16, height: 0.2, depth: 5.4 },
    scene
  );
  ground.position = new Vector3(0, -0.1, 0.6);
  ground.material = lawnMat;

  // Stone walkway from wrought-iron street gate to classical villa porch
  const gardenWalkway = MeshBuilder.CreateBox(
    'villaGardenWalkway',
    { width: 12.2, height: 0.04, depth: 1.45 },
    scene
  );
  gardenWalkway.position = new Vector3(-0.6, 0.02, 0.45);
  gardenWalkway.material = pathMat;
  gardenWalkway.isPickable = false;

  // Classical Villa Facade & Columns
  const villaFacade = MeshBuilder.CreateBox(
    'villaFacade',
    { width: 8.4, height: 5.8, depth: 2.2 },
    scene
  );
  villaFacade.position = new Vector3(2.2, 2.9, 2.8);
  villaFacade.material = stoneMat;

  [-0.6, 0.8, 3.6, 5.0].forEach((x, idx) => {
    const col = MeshBuilder.CreateCylinder(
      `villaCol_${idx}`,
      { diameter: 0.34, height: 4.4 },
      scene
    );
    col.position = new Vector3(x, 2.2, 1.65);
    col.material = stoneMat;
  });

  // Phase 9 (T-39): 2D paper-cutout Cairo skyline & upper shuttered villa windows
  attachVillaGardenDioramaAccents(scene);

  // Diegetic Omnibus 12 Stop — Zamalek Bridge (opens 1947 Cairo Transit Map)
  const busSignMat = new StandardMaterial('villaBusSignMat', scene);
  busSignMat.diffuseColor = new Color3(0.18, 0.31, 0.48);
  const busBrassMat = new StandardMaterial('villaBusBrassMat', scene);
  busBrassMat.diffuseColor = new Color3(0.84, 0.69, 0.35);

  const busPole = MeshBuilder.CreateCylinder(
    'villa_bus_stop_pole',
    { diameter: 0.1, height: 2.85 },
    scene
  );
  busPole.position = new Vector3(-5.2, 1.42, 1.15);
  busPole.material = ironMat;

  const busSign = MeshBuilder.CreateBox(
    'villa_bus_stop_sign',
    { width: 0.96, height: 0.56, depth: 0.1 },
    scene
  );
  busSign.position = new Vector3(-5.2, 2.7, 1.15);
  busSign.material = busSignMat;

  const busPlaque = MeshBuilder.CreateBox(
    'villa_bus_stop_plaque',
    { width: 0.72, height: 0.32, depth: 0.12 },
    scene
  );
  busPlaque.position = new Vector3(-5.2, 2.7, 1.15);
  busPlaque.material = busBrassMat;

  // Grand double doors into Villa Salon
  const salonDoor = MeshBuilder.CreateBox(
    'villa_salon_door',
    { width: 1.75, height: 2.75, depth: 0.24 },
    scene
  );
  salonDoor.position = new Vector3(2.2, 1.38, 1.68);
  salonDoor.material = woodMat;

  const player = createGrounded2DCharacter(scene, 'villa_garden_player', 'player');
  player.root.position = new Vector3(
    Math.max(GARDEN_MIN_X, Math.min(GARDEN_MAX_X, initialPosition.x)),
    0,
    GARDEN_Z
  );

  const npcSpawner = createSceneNpcSpawner(
    scene,
    'villa_garden',
    initialTimeSlot,
    targetDay,
    targetMinute
  );

  const passerbyManager = createPasserbyManager(
    scene,
    'villa_garden',
    { minX: GARDEN_MIN_X + 0.8, maxX: GARDEN_MAX_X - 0.8, z: 1.1 },
    targetDay,
    initialTimeSlot,
    [
      { id: 'garden_west_edge', x: GARDEN_MIN_X - 0.3, kind: 'edge' },
      { id: 'villa_bus_stop', x: -5.2, kind: 'transit' },
      { id: 'villa_salon_door', x: 2.2, kind: 'door' },
      { id: 'garden_east_edge', x: GARDEN_MAX_X + 0.3, kind: 'edge' },
    ]
  );

  let keyboardDir = 0;
  let mobileDir = 0;
  let targetX: number | null = null;
  let pendingInteractableId: InteractableId | null = null;
  let pendingPasserbyId: string | null = null;
  let lastReportedTargetsSig = '';
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  const computeNearbyTargets = (pos: Point2D): NearbyInteractionTarget[] =>
    rankNearbyInteractionTargets({
      location: 'villa_garden',
      playerPosition: pos,
      timeSlot: targetSlot,
      day: targetDay,
      minuteOfDay: targetMinute,
      liveNpcPositions: npcSpawner.getAllLiveNpcPositions(),
      nearbyPasserby: passerbyManager.findNearestWithDistance(pos),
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
    const targets = computeNearbyTargets(pos);
    const chosen = targets[slotIndex];
    if (!chosen) return;
    pendingInteractableId = null;
    pendingPasserbyId = null;
    targetX = null;
    if (chosen.kind === 'interactable') {
      callbacks.onInteract(chosen.id, pos);
    } else if (callbacks.onInteractPasserby) {
      callbacks.onInteractPasserby(chosen.actor.id, pos);
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    if (callbacks.isOverlayOpen()) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;

    const picked = pick.pickedMesh as Mesh;
    const id = resolveVillaGardenInteractable(picked.name);
    if (id) {
      const target = getInteractableById(
        id,
        undefined,
        targetSlot,
        targetDay,
        targetMinute
      );
      if (!target || target.location !== 'villa_garden') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(id, pos);
      } else {
        pendingInteractableId = id;
        targetX = Math.max(GARDEN_MIN_X, Math.min(GARDEN_MAX_X, target.position.x));
      }
      return;
    }

    const passerbyId = resolvePasserbyIdFromMesh(picked.name);
    if (passerbyId && callbacks.onInteractPasserby) {
      const pos = getPlayerPos();
      if (passerbyManager.isWithinRange(pos, passerbyId)) {
        pendingInteractableId = null;
        pendingPasserbyId = null;
        targetX = null;
        callbacks.onInteractPasserby(passerbyId, pos);
      } else {
        const actorPos = passerbyManager.getActorPosition(passerbyId);
        if (actorPos) {
          pendingInteractableId = null;
          pendingPasserbyId = passerbyId;
          targetX = Math.max(GARDEN_MIN_X, Math.min(GARDEN_MAX_X, actorPos.x));
        }
      }
      return;
    }

    if (picked.name === 'villaGround' && pick.pickedPoint) {
      pendingInteractableId = null;
      pendingPasserbyId = null;
      targetX = Math.max(GARDEN_MIN_X, Math.min(GARDEN_MAX_X, pick.pickedPoint.x));
    }
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    const p = STREET_LIGHTING[targetSlot];
    const lf = Math.min(1, dt * 3.0);
    scene.clearColor.r += (p.clearColor.r - scene.clearColor.r) * lf;
    scene.clearColor.g += (p.clearColor.g - scene.clearColor.g) * lf;
    scene.clearColor.b += (p.clearColor.b - scene.clearColor.b) * lf;
    hemi.intensity += (p.hemiIntensity - hemi.intensity) * lf;
    Color3.LerpToRef(hemi.diffuse, p.hemiDiffuse, lf, hemi.diffuse);
    porchLight.intensity += (Math.max(0.6, p.lampIntensity) - porchLight.intensity) * lf;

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
        GARDEN_MIN_X,
        Math.min(GARDEN_MAX_X, player.root.position.x + activeDir * 3.5 * dt)
      );
      player.billboard.scaling.x = activeDir < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetX !== null) {
      const diff = targetX - player.root.position.x;
      if (Math.abs(diff) > 0.12) {
        const dir = Math.sign(diff);
        player.root.position.x += dir * Math.min(Math.abs(diff), 3.5 * dt);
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
    const simPaused = callbacks.isSimulationPaused
      ? callbacks.isSimulationPaused()
      : blocked;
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
        targetDay,
        targetMinute
      );
      if (
        pendingTarget &&
        pendingTarget.location === 'villa_garden' &&
        isWithinInteractionRange(currentPos, pendingTarget)
      ) {
        const idToTrigger = pendingInteractableId;
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(idToTrigger, currentPos);
      }
    }

    passerbyManager.update(dt, simPaused, conversingSpeakerId, currentPos);

    if (!blocked && pendingPasserbyId && callbacks.onInteractPasserby) {
      if (passerbyManager.isWithinRange(currentPos, pendingPasserbyId)) {
        const actorToTrigger = pendingPasserbyId;
        pendingPasserbyId = null;
        targetX = null;
        callbacks.onInteractPasserby(actorToTrigger, currentPos);
      }
    }

    const targets = blocked ? [] : computeNearbyTargets(currentPos);
    const sig = getNearbyTargetsSignature(targets);
    if (sig !== lastReportedTargetsSig) {
      lastReportedTargetsSig = sig;
      if (callbacks.onNearbyTargetsChange) {
        callbacks.onNearbyTargetsChange(targets, currentPos);
      } else {
        const primaryInteractable =
          targets.find((t) => t.kind === 'interactable')?.id ?? null;
        const primaryPasserby =
          targets.find((t) => t.kind === 'passerby')?.actor ?? null;
        callbacks.onNearbyChange(primaryInteractable, currentPos);
        callbacks.onNearbyPasserbyChange?.(primaryPasserby, currentPos);
      }
    }
  });

  return {
    scene,
    setVisualMode: (mono) => monoCtrl.setEnabled(mono),
    setTimeSlot: (slot) => {
      targetSlot = slot;
      npcSpawner.sync(slot, targetDay, targetMinute);
      passerbyManager.sync(targetDay, slot);
    },
    setDay: (day) => {
      targetDay = day;
      npcSpawner.sync(targetSlot, day, targetMinute);
      passerbyManager.sync(day, targetSlot);
    },
    setClock: (day, minuteOfDay, slot) => {
      targetDay = day;
      targetMinute = minuteOfDay;
      targetSlot = slot;
      npcSpawner.sync(slot, day, minuteOfDay);
    },
    setInputDirection: (dir) => {
      mobileDir = callbacks.isOverlayOpen() ? 0 : dir;
    },
    triggerInteract,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      passerbyManager.dispose();
      scene.dispose();
    },
  };
}
