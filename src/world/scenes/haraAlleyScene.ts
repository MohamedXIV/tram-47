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
import { attachHaraDioramaAccents } from '../dioramaAccents';
import { STREET_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';
import {
  createSceneNpcSpawner,
  resolveSceneNpcInteractableFromMesh,
} from '../sceneNpcSpawner';
import { createPasserbyManager, resolvePasserbyIdFromMesh } from '../passerbyManager';
import {
  createCairoStoneTexture,
  createCobblestoneTexture,
  createMashrabiyaTexture,
  createStripedAwningTexture,
  createWarmPlasterTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface HaraAlleyCallbacks {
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

const HARA_MIN_X = -5.6;
const HARA_MAX_X = 6.2;
const HARA_Z = 0.4;

function resolveHaraInteractableFromMesh(meshName: string): InteractableId | null {
  const npcId = resolveSceneNpcInteractableFromMesh(meshName);
  if (npcId) return npcId;
  if (meshName.startsWith('hara_barber_door')) return 'hara_barber_door';
  if (meshName.startsWith('hara_sitt_neamat_door')) return 'hara_sitt_neamat_door';
  if (meshName.startsWith('hara_room_door')) return 'hara_room_door';
  if (meshName.startsWith('hara_pension_door')) return 'hara_pension_door';
  if (meshName.startsWith('hara_ostaz_kamal_door')) return 'hara_ostaz_kamal_door';
  if (meshName.startsWith('hara_news_board')) return 'hara_news_board';
  if (meshName.startsWith('hara_tram_stop')) return 'hara_tram_stop';
  return null;
}

/**
 * Tier 1 / Act 1 Starting Scene: 1947 Cairo Hara Sha'biya (Working-Class Alley).
 * Features tactile paper-diorama stone & plaster facades, carved mashrabiya wood balconies,
 * Usta Hanafi's barbershop, sidewalk ahwa, hanging lanterns, and the archway to Tram 47 Avenue.
 */
export function createHaraAlleyScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: HaraAlleyCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  let targetDay: number = callbacks.initialDay ?? 1;
  let targetMinute: number = callbacks.initialMinuteOfDay ?? 450;
  const startProfile = STREET_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  const camera = new FreeCamera('haraCam', new Vector3(0, 2.6, -14.5), scene);
  camera.fov = 0.42;
  camera.setTarget(new Vector3(0, 1.5, 0.5));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('haraHemi', new Vector3(0, 1, -0.2), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const lanternLight = new PointLight('haraLantern', new Vector3(0.6, 3.3, 0.8), scene);
  lanternLight.diffuse = new Color3(1.0, 0.82, 0.5);
  lanternLight.intensity = Math.max(0.65, startProfile.lampIntensity);
  lanternLight.range = 12;

  const cobbleMat = new StandardMaterial('haraCobbleMat', scene);
  const cobbleTex = createCobblestoneTexture(scene, 'haraCobbleTex');
  cobbleTex.uScale = 5;
  cobbleTex.vScale = 2;
  cobbleMat.diffuseTexture = cobbleTex;
  cobbleMat.specularColor = new Color3(0.08, 0.08, 0.08);

  const stoneMat = new StandardMaterial('haraStoneMat', scene);
  const stoneTex = createCairoStoneTexture(scene, 'haraStoneTex');
  stoneTex.uScale = 1.6;
  stoneTex.vScale = 2;
  stoneMat.diffuseTexture = stoneTex;
  stoneMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const plasterMat = new StandardMaterial('haraPlasterMat', scene);
  const plasterTex = createWarmPlasterTexture(scene, 'haraPlasterTex', '#d7b58d');
  plasterTex.uScale = 1.4;
  plasterTex.vScale = 1.8;
  plasterMat.diffuseTexture = plasterTex;
  plasterMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const mashrabiyaMat = new StandardMaterial('haraMashrabiyaMat', scene);
  mashrabiyaMat.diffuseTexture = createMashrabiyaTexture(scene, 'haraMashrabiyaTex');
  mashrabiyaMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const woodMat = new StandardMaterial('haraWoodMat', scene);
  woodMat.diffuseColor = new Color3(0.32, 0.21, 0.13);

  const barberAwningMat = new StandardMaterial('haraBarberAwningMat', scene);
  const awningTex = createStripedAwningTexture(
    scene,
    'haraBarberAwningTex',
    '#8d2a2f',
    '#ead39c'
  );
  awningTex.uScale = 2;
  barberAwningMat.diffuseTexture = awningTex;
  barberAwningMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const lanternMat = new StandardMaterial('haraLanternMat', scene);
  lanternMat.emissiveColor = new Color3(0.98, 0.78, 0.42);

  // Alley cobblestone ground
  const ground = MeshBuilder.CreateBox(
    'haraGround',
    { width: 16, height: 0.2, depth: 5 },
    scene
  );
  ground.position = new Vector3(0, -0.1, 0.6);
  ground.material = cobbleMat;

  // Traditional Old Cairo row houses with carved wooden mashrabiya balconies
  const houses = [
    { x: -4.2, w: 3.4, h: 5.2, mat: plasterMat },
    { x: -0.8, w: 3.6, h: 5.6, mat: stoneMat },
    { x: 2.8, w: 3.4, h: 5.0, mat: plasterMat },
  ];
  houses.forEach((h, i) => {
    const body = MeshBuilder.CreateBox(
      `haraHouse_${i}`,
      { width: h.w, height: h.h, depth: 1.6 },
      scene
    );
    body.position = new Vector3(h.x, h.h / 2, 2.5);
    body.material = h.mat;

    const mashrabiya = MeshBuilder.CreateBox(
      `mashrabiya_${i}`,
      { width: 1.6, height: 1.35, depth: 0.55 },
      scene
    );
    mashrabiya.position = new Vector3(h.x, 3.25, 1.55);
    mashrabiya.material = mashrabiyaMat;
  });

  // Phase 9 (T-38): 2D Diorama Skyline, Shuttered Windows & Vintage Poster
  attachHaraDioramaAccents(scene);

  // Hanging lantern string
  for (let i = -3; i <= 3; i++) {
    const bulb = MeshBuilder.CreateSphere(
      `haraBulb_${i}`,
      { diameter: 0.24 },
      scene
    );
    bulb.position = new Vector3(i * 1.6, 3.7, 0.9);
    bulb.material = lanternMat;
  }

  // Landmark 0: Usta Hanafi's Hara Barbershop Entrance (walk-in venue, x = -4.2)
  const barberDoor = MeshBuilder.CreateBox(
    'hara_barber_door',
    { width: 1.3, height: 2.25, depth: 0.22 },
    scene
  );
  barberDoor.position = new Vector3(-4.2, 1.12, 1.62);
  barberDoor.material = woodMat;

  const barberAwning = MeshBuilder.CreateBox(
    'hara_barber_door_awning',
    { width: 2.1, height: 0.24, depth: 0.85 },
    scene
  );
  barberAwning.position = new Vector3(-4.2, 2.45, 1.38);
  barberAwning.rotation.x = 0.22;
  barberAwning.material = barberAwningMat;

  // Landmark 0b: Sitt Neamat's Private Home Door (x = -3.0)
  const sittNeamatDoor = MeshBuilder.CreateBox(
    'hara_sitt_neamat_door',
    { width: 1.05, height: 2.15, depth: 0.2 },
    scene
  );
  sittNeamatDoor.position = new Vector3(-3.0, 1.08, 1.62);
  sittNeamatDoor.material = woodMat;

  // Landmark 1: Alley House Door (leads up to Rooftop Room when leased, x = -1.8)
  const roomDoor = MeshBuilder.CreateBox(
    'hara_room_door',
    { width: 1.25, height: 2.35, depth: 0.22 },
    scene
  );
  roomDoor.position = new Vector3(-1.8, 1.18, 1.62);
  roomDoor.material = woodMat;

  // Landmark 1b: El-Wadi Pension Entrance (1947 Cairo temporary lodging, x = 0.2)
  const pensionAwningMat = new StandardMaterial('haraPensionAwningMat', scene);
  const pensionAwningTex = createStripedAwningTexture(
    scene,
    'haraPensionAwningTex',
    '#274c3e',
    '#ead9b1'
  );
  pensionAwningTex.uScale = 2;
  pensionAwningMat.diffuseTexture = pensionAwningTex;
  pensionAwningMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const pensionDoor = MeshBuilder.CreateBox(
    'hara_pension_door',
    { width: 1.35, height: 2.35, depth: 0.22 },
    scene
  );
  pensionDoor.position = new Vector3(0.2, 1.18, 1.62);
  pensionDoor.material = woodMat;

  const pensionAwning = MeshBuilder.CreateBox(
    'hara_pension_door_awning',
    { width: 2.0, height: 0.22, depth: 0.78 },
    scene
  );
  pensionAwning.position = new Vector3(0.2, 2.52, 1.38);
  pensionAwning.rotation.x = 0.2;
  pensionAwning.material = pensionAwningMat;

  // Landmark 1c: Ostaz Kamal's Private Study & Home Door (x = 3.7)
  const ostazKamalDoor = MeshBuilder.CreateBox(
    'hara_ostaz_kamal_door',
    { width: 1.08, height: 2.18, depth: 0.2 },
    scene
  );
  ostazKamalDoor.position = new Vector3(3.7, 1.09, 1.62);
  ostazKamalDoor.material = woodMat;

  // Landmark 2: Sidewalk Ahwa Table
  const ahwaTable = MeshBuilder.CreateBox(
    'ahwaTable',
    { width: 1.1, height: 0.65, depth: 0.7 },
    scene
  );
  ahwaTable.position = new Vector3(1.5, 0.33, 1.35);
  ahwaTable.material = woodMat;

  // Landmark 3: Neighborhood Newspaper Board
  const newsBoard = MeshBuilder.CreateBox(
    'hara_news_board',
    { width: 1.0, height: 1.4, depth: 0.16 },
    scene
  );
  newsBoard.position = new Vector3(2.6, 1.1, 1.55);
  newsBoard.material = woodMat;

  // Landmark 4: Diegetic Tram 47 Stop — El-Sayeda Zeinab (opens 1947 Cairo Transit Map)
  const tramSignMat = new StandardMaterial('haraTramSignMat', scene);
  tramSignMat.diffuseColor = new Color3(0.16, 0.36, 0.28);
  const tramBrassMat = new StandardMaterial('haraTramBrassMat', scene);
  tramBrassMat.diffuseColor = new Color3(0.84, 0.69, 0.35);

  const tramPole = MeshBuilder.CreateCylinder(
    'hara_tram_stop_pole',
    { diameter: 0.1, height: 2.8 },
    scene
  );
  tramPole.position = new Vector3(5.4, 1.4, 1.35);
  tramPole.material = woodMat;

  const tramSign = MeshBuilder.CreateBox(
    'hara_tram_stop_sign',
    { width: 0.95, height: 0.54, depth: 0.1 },
    scene
  );
  tramSign.position = new Vector3(5.4, 2.65, 1.35);
  tramSign.material = tramSignMat;

  const tramPlaque = MeshBuilder.CreateBox(
    'hara_tram_stop_plaque',
    { width: 0.74, height: 0.32, depth: 0.12 },
    scene
  );
  tramPlaque.position = new Vector3(5.4, 2.65, 1.35);
  tramPlaque.material = tramBrassMat;

  const tramBench = MeshBuilder.CreateBox(
    'hara_tram_stop_bench',
    { width: 1.5, height: 0.45, depth: 0.5 },
    scene
  );
  tramBench.position = new Vector3(5.4, 0.23, 1.52);
  tramBench.material = woodMat;

  const player = createGrounded2DCharacter(scene, 'hara_player', 'player');
  player.root.position = new Vector3(
    Math.max(HARA_MIN_X, Math.min(HARA_MAX_X, initialPosition.x)),
    0,
    HARA_Z
  );

  const npcSpawner = createSceneNpcSpawner(
    scene,
    'hara_alley',
    initialTimeSlot,
    targetDay,
    targetMinute
  );

  const passerbyManager = createPasserbyManager(
    scene,
    'hara_alley',
    { minX: HARA_MIN_X + 0.8, maxX: HARA_MAX_X - 1.0, z: 1.05 },
    targetDay,
    initialTimeSlot,
    [
      { id: 'hara_west_edge', x: HARA_MIN_X - 0.3, kind: 'edge' },
      { id: 'hara_barber_door', x: -4.2, kind: 'door' },
      { id: 'hara_sitt_neamat_door', x: -3.0, kind: 'door' },
      { id: 'hara_room_door', x: -1.8, kind: 'door' },
      { id: 'hara_pension_door', x: 0.2, kind: 'door' },
      { id: 'hara_ostaz_kamal_door', x: 3.7, kind: 'door' },
      { id: 'hara_tram_stop', x: 5.4, kind: 'transit' },
      { id: 'hara_east_edge', x: HARA_MAX_X + 0.3, kind: 'edge' },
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
      location: 'hara_alley',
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
    const interactableId = resolveHaraInteractableFromMesh(picked.name);
    if (interactableId) {
      const target = getInteractableById(
        interactableId,
        undefined,
        targetSlot,
        targetDay,
        targetMinute
      );
      if (!target || target.location !== 'hara_alley') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(interactableId, pos);
      } else {
        pendingInteractableId = interactableId;
        targetX = Math.max(HARA_MIN_X, Math.min(HARA_MAX_X, target.position.x));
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
          targetX = Math.max(HARA_MIN_X, Math.min(HARA_MAX_X, actorPos.x));
        }
      }
      return;
    }

    if (picked.name === 'haraGround' && pick.pickedPoint) {
      pendingInteractableId = null;
      pendingPasserbyId = null;
      targetX = Math.max(HARA_MIN_X, Math.min(HARA_MAX_X, pick.pickedPoint.x));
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
    lanternLight.intensity += (Math.max(0.65, p.lampIntensity) - lanternLight.intensity) * lf;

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
        HARA_MIN_X,
        Math.min(HARA_MAX_X, player.root.position.x + activeDir * 3.4 * dt)
      );
      player.billboard.scaling.x = activeDir < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetX !== null) {
      const diff = targetX - player.root.position.x;
      if (Math.abs(diff) > 0.12) {
        const dir = Math.sign(diff);
        player.root.position.x += dir * Math.min(Math.abs(diff), 3.4 * dt);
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

    camera.position.x += (player.root.position.x * 0.55 - camera.position.x) * Math.min(1, dt * 4);
    camera.setTarget(new Vector3(camera.position.x, 1.5, 0.5));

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
        targetDay,
        targetMinute
      );
      if (
        pendingTarget &&
        pendingTarget.location === 'hara_alley' &&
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
        const primaryPasserby =
          nextTargets.find((t) => t.kind === 'passerby')?.actor ?? null;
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
