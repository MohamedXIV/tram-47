import {
  Color3,
  DirectionalLight,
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
import { attachStreetDioramaAccents } from '../dioramaAccents';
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
  createSidewalkFlagstoneTexture,
  createStripedAwningTexture,
  createWarmPlasterTexture,
} from '../textureFactory';

export interface StreetSceneCallbacks {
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

export interface ManagedScene {
  scene: Scene;
  setVisualMode: (monochrome: boolean) => void;
  setTimeSlot: (slot: TimeSlot) => void;
  setDay?: (day: number) => void;
  setClock?: (day: number, minuteOfDay: number, slot: TimeSlot) => void;
  setInputDirection: (dir: number) => void;
  triggerInteract: (slotIndex?: number) => void;
  dispose: () => void;
}

const STREET_MIN_X = -8.5;
const STREET_MAX_X = 11.2;
const SIDEWALK_Z = 0.4;

function resolveStreetInteractableFromMesh(meshName: string): InteractableId | null {
  const npcId = resolveSceneNpcInteractableFromMesh(meshName);
  if (npcId) return npcId;
  if (meshName === 'buildingDoor') return 'building_door';
  if (meshName.startsWith('street_barber_door')) return 'street_barber_door';
  if (meshName.startsWith('street_tailor_door')) return 'street_tailor_door';
  if (meshName.startsWith('tram_stop')) return 'tram_stop';
  if (meshName.startsWith('newspaper_stand')) return 'newspaper_stand';
  if (meshName.startsWith('neighborhood_shopfront')) return 'neighborhood_shopfront';
  if (
    meshName.startsWith('zamalek_shop') ||
    meshName === 'shopAwning' ||
    meshName === 'shopWindow'
  ) {
    return 'zamalek_shop';
  }
  return null;
}

export function createStreetScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: StreetSceneCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  let targetDay: number = callbacks.initialDay ?? 1;
  let targetMinute: number = callbacks.initialMinuteOfDay ?? 450;
  const startProfile = STREET_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = startProfile.fogColor.clone();
  scene.fogDensity = startProfile.fogDensity;

  // Telephoto Perspective Camera (FOV ~24 deg) pulled back for vintage cinema lens compression
  const camera = new FreeCamera('streetCam', new Vector3(0, 2.55, -16.5), scene);
  camera.fov = 0.42;
  camera.setTarget(new Vector3(0, 1.85, 0));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();
  hemi.groundColor = startProfile.hemiGround.clone();

  const dirLight = new DirectionalLight('sunMoonDir', new Vector3(0.35, -0.8, 0.45), scene);
  dirLight.intensity = startProfile.dirIntensity;
  dirLight.diffuse = startProfile.dirDiffuse.clone();

  const stoneMat = new StandardMaterial('stoneMat', scene);
  const stoneTex = createCairoStoneTexture(scene, 'streetCairoStone');
  stoneTex.uScale = 2.5;
  stoneTex.vScale = 1.8;
  stoneMat.diffuseTexture = stoneTex;
  stoneMat.specularColor = new Color3(0.08, 0.08, 0.08);

  const warmPlasterMat = new StandardMaterial('warmPlaster', scene);
  const plasterTex = createWarmPlasterTexture(scene, 'streetWarmPlaster');
  plasterTex.uScale = 2.2;
  plasterTex.vScale = 1.8;
  warmPlasterMat.diffuseTexture = plasterTex;
  warmPlasterMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const darkTrimMat = new StandardMaterial('darkTrim', scene);
  darkTrimMat.diffuseColor = new Color3(0.24, 0.19, 0.16);

  const brassMat = new StandardMaterial('streetBrassMat', scene);
  brassMat.diffuseColor = new Color3(0.82, 0.67, 0.34);

  const tramSignMat = new StandardMaterial('tramSignMat', scene);
  tramSignMat.diffuseColor = new Color3(0.16, 0.36, 0.28);

  const emeraldAwningMat = new StandardMaterial('emeraldAwningMat', scene);
  const emeraldAwningTex = createStripedAwningTexture(
    scene,
    'streetEmeraldAwningTex',
    '#24594c',
    '#efe2c4'
  );
  emeraldAwningTex.uScale = 2;
  emeraldAwningMat.diffuseTexture = emeraldAwningTex;
  emeraldAwningMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const newsprintMat = new StandardMaterial('streetNewsprintMat', scene);
  newsprintMat.diffuseColor = new Color3(0.92, 0.87, 0.76);

  const windowGlowMat = new StandardMaterial('windowGlow', scene);
  windowGlowMat.diffuseColor = new Color3(1.0, 0.88, 0.62);
  windowGlowMat.emissiveColor = startProfile.windowEmissive.clone();

  const sidewalkMat = new StandardMaterial('sidewalkMat', scene);
  const sidewalkTex = createSidewalkFlagstoneTexture(scene, 'streetSidewalkTex');
  sidewalkTex.uScale = 10;
  sidewalkTex.vScale = 1.2;
  sidewalkMat.diffuseTexture = sidewalkTex;
  sidewalkMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const roadMat = new StandardMaterial('roadMat', scene);
  const cobbleTex = createCobblestoneTexture(scene, 'streetCobbleTex');
  cobbleTex.uScale = 12;
  cobbleTex.vScale = 2.4;
  roadMat.diffuseTexture = cobbleTex;
  roadMat.specularColor = new Color3(0.08, 0.08, 0.08);

  // Layer 2: Playable Sidewalk
  const sidewalk = MeshBuilder.CreateBox(
    'sidewalk',
    { width: 34, height: 0.22, depth: 3.6 },
    scene
  );
  sidewalk.position = new Vector3(1, -0.11, 0.5);
  sidewalk.material = sidewalkMat;

  // Layer 3: Road & Tram Tracks
  const road = MeshBuilder.CreateBox(
    'road',
    { width: 38, height: 0.1, depth: 6.5 },
    scene
  );
  road.position = new Vector3(1, -0.25, -4.4);
  road.material = roadMat;

  const railMat = new StandardMaterial('railMat', scene);
  railMat.diffuseColor = new Color3(0.6, 0.62, 0.65);
  [-3.8, -5.0].forEach((z, idx) => {
    const rail = MeshBuilder.CreateBox(
      `tramRail_${idx}`,
      { width: 38, height: 0.04, depth: 0.08 },
      scene
    );
    rail.position = new Vector3(1, -0.19, z);
    rail.material = railMat;
  });

  // Animated 1947 Cairo Tram Car
  const tramBody = MeshBuilder.CreateBox(
    'tramCar',
    { width: 5.2, height: 2.3, depth: 1.5 },
    scene
  );
  tramBody.position = new Vector3(-16, 1.05, -4.4);
  const tramMat = new StandardMaterial('tramMat', scene);
  tramMat.diffuseColor = new Color3(0.72, 0.32, 0.22);
  tramBody.material = tramMat;

  const tramWin = MeshBuilder.CreateBox(
    'tramWin',
    { width: 4.4, height: 0.72, depth: 1.54 },
    scene
  );
  tramWin.position.y = 0.32;
  tramWin.parent = tramBody;
  tramWin.material = windowGlowMat;

  // Diegetic Landmark 1: Tram 47 Stop Sign & Wooden Bench (x = -6.2, opens 1947 Transit Map)
  const tramStopDef = getInteractableById('tram_stop')!;
  const tramStopX = tramStopDef.position.x;

  const tramStopPole = MeshBuilder.CreateCylinder(
    'tram_stop_pole',
    { diameter: 0.1, height: 2.9 },
    scene
  );
  tramStopPole.position = new Vector3(tramStopX - 0.75, 1.45, -0.85);
  tramStopPole.material = darkTrimMat;

  const tramStopSign = MeshBuilder.CreateBox(
    'tram_stop_sign',
    { width: 0.9, height: 0.52, depth: 0.08 },
    scene
  );
  tramStopSign.position = new Vector3(tramStopX - 0.75, 2.75, -0.85);
  tramStopSign.material = tramSignMat;

  const tramStopPlaque = MeshBuilder.CreateBox(
    'tram_stop_plaque',
    { width: 0.72, height: 0.34, depth: 0.1 },
    scene
  );
  tramStopPlaque.position = new Vector3(tramStopX - 0.75, 2.75, -0.85);
  tramStopPlaque.material = brassMat;

  const tramStopBench = MeshBuilder.CreateBox(
    'tram_stop_bench',
    { width: 1.85, height: 0.48, depth: 0.55 },
    scene
  );
  tramStopBench.position = new Vector3(tramStopX + 0.45, 0.24, 1.35);
  tramStopBench.material = darkTrimMat;

  // Near-Side Modular 1947 Cairo Buildings
  const mainBuilding = MeshBuilder.CreateBox(
    'mainBuilding',
    { width: 9.5, height: 7.5, depth: 3.0 },
    scene
  );
  mainBuilding.position = new Vector3(-1.5, 3.75, 3.6);
  mainBuilding.material = warmPlasterMat;

  // Diegetic Landmark 2: Apartment Building Entrance (x = -1.5)
  const buildingDoor = MeshBuilder.CreateBox(
    'buildingDoor',
    { width: 1.65, height: 2.6, depth: 0.3 },
    scene
  );
  buildingDoor.position = new Vector3(-1.5, 1.3, 2.05);
  buildingDoor.material = darkTrimMat;

  const doorLamp = new PointLight('doorLamp', new Vector3(-1.5, 3.1, 1.3), scene);
  doorLamp.diffuse = new Color3(1.0, 0.84, 0.56);
  doorLamp.intensity = startProfile.doorLampIntensity;
  doorLamp.range = 7.5;

  // Diegetic Walk-In Venue A: Effendiya Barber Salon Doorway (x = 1.0)
  const streetBarberDoor = MeshBuilder.CreateBox(
    'street_barber_door',
    { width: 1.25, height: 2.35, depth: 0.26 },
    scene
  );
  streetBarberDoor.position = new Vector3(1.0, 1.18, 2.05);
  streetBarberDoor.material = darkTrimMat;

  const streetBarberAwning = MeshBuilder.CreateBox(
    'street_barber_door_awning',
    { width: 2.1, height: 0.24, depth: 0.9 },
    scene
  );
  streetBarberAwning.position = new Vector3(1.0, 2.58, 1.68);
  streetBarberAwning.rotation.x = 0.22;
  streetBarberAwning.material = emeraldAwningMat;

  const streetBarberSign = MeshBuilder.CreateBox(
    'street_barber_door_sign',
    { width: 1.85, height: 0.3, depth: 0.14 },
    scene
  );
  streetBarberSign.position = new Vector3(1.0, 2.95, 2.05);
  streetBarberSign.material = brassMat;

  [-4.2, -1.5, 1.2].forEach((x, idx) => {
    const win = MeshBuilder.CreateBox(
      `win_${idx}`,
      { width: 1.15, height: 1.6, depth: 0.18 },
      scene
    );
    win.position = new Vector3(x, 4.6, 2.06);
    win.material = windowGlowMat;

    const balcony = MeshBuilder.CreateBox(
      `balcony_${idx}`,
      { width: 1.6, height: 0.65, depth: 0.55 },
      scene
    );
    balcony.position = new Vector3(x, 3.65, 1.85);
    balcony.material = darkTrimMat;
  });

  // Diegetic Landmark 3: 1947 Street Newsstand (x = 3.4)
  const newsstandDef = getInteractableById('newspaper_stand')!;
  const newsstandX = newsstandDef.position.x;

  const newsBase = MeshBuilder.CreateBox(
    'newspaper_stand_base',
    { width: 1.45, height: 1.05, depth: 0.78 },
    scene
  );
  newsBase.position = new Vector3(newsstandX, 0.525, 1.55);
  newsBase.material = darkTrimMat;

  const newsStack = MeshBuilder.CreateBox(
    'newspaper_stand_stack',
    { width: 1.12, height: 0.18, depth: 0.56 },
    scene
  );
  newsStack.position = new Vector3(newsstandX, 1.14, 1.5);
  newsStack.material = newsprintMat;

  const awningMat = new StandardMaterial('awningMat', scene);
  const burgundyAwningTex = createStripedAwningTexture(
    scene,
    'streetBurgundyAwningTex',
    '#8d2a2f',
    '#ead39c'
  );
  burgundyAwningTex.uScale = 2;
  awningMat.diffuseTexture = burgundyAwningTex;
  awningMat.specularColor = new Color3(0.05, 0.05, 0.05);

  const newsRoof = MeshBuilder.CreateBox(
    'newspaper_stand_roof',
    { width: 1.68, height: 0.16, depth: 0.96 },
    scene
  );
  newsRoof.position = new Vector3(newsstandX, 2.15, 1.48);
  newsRoof.rotation.x = 0.16;
  newsRoof.material = awningMat;

  [-0.65, 0.65].forEach((offset, idx) => {
    const post = MeshBuilder.CreateCylinder(
      `newspaper_stand_post_${idx}`,
      { diameter: 0.07, height: 1.15 },
      scene
    );
    post.position = new Vector3(newsstandX + offset, 1.58, 1.25);
    post.material = darkTrimMat;
  });

  // Diegetic Walk-In Venue B: Effendiya Tailor & Haberdashery Doorway (x = 5.0)
  const streetTailorDoor = MeshBuilder.CreateBox(
    'street_tailor_door',
    { width: 1.25, height: 2.35, depth: 0.24 },
    scene
  );
  streetTailorDoor.position = new Vector3(4.85, 1.18, 2.05);
  streetTailorDoor.material = darkTrimMat;

  const streetTailorAwning = MeshBuilder.CreateBox(
    'street_tailor_door_awning',
    { width: 1.95, height: 0.24, depth: 0.9 },
    scene
  );
  streetTailorAwning.position = new Vector3(4.85, 2.58, 1.68);
  streetTailorAwning.rotation.x = 0.22;
  streetTailorAwning.material = awningMat;

  const streetTailorSign = MeshBuilder.CreateBox(
    'street_tailor_door_sign',
    { width: 1.8, height: 0.3, depth: 0.14 },
    scene
  );
  streetTailorSign.position = new Vector3(4.85, 2.95, 2.05);
  streetTailorSign.material = brassMat;

  // Diegetic Landmark 4: Zamalek Furnishings Storefront (x = 7.2)
  const shopBuilding = MeshBuilder.CreateBox(
    'shopBuilding',
    { width: 10.5, height: 6.4, depth: 3.0 },
    scene
  );
  shopBuilding.position = new Vector3(8.5, 3.2, 3.6);
  shopBuilding.material = stoneMat;

  const awning = MeshBuilder.CreateBox(
    'shopAwning',
    { width: 3.4, height: 0.32, depth: 1.2 },
    scene
  );
  awning.position = new Vector3(7.1, 2.75, 1.6);
  awning.rotation.x = 0.25;
  awning.material = awningMat;

  const shopWin = MeshBuilder.CreateBox(
    'shopWindow',
    { width: 2.1, height: 1.9, depth: 0.16 },
    scene
  );
  shopWin.position = new Vector3(7.4, 1.4, 2.08);
  shopWin.material = windowGlowMat;

  const shopDoor = MeshBuilder.CreateBox(
    'zamalek_shop_door',
    { width: 1.2, height: 2.35, depth: 0.24 },
    scene
  );
  shopDoor.position = new Vector3(6.2, 1.18, 2.05);
  shopDoor.material = darkTrimMat;

  const shopSign = MeshBuilder.CreateBox(
    'zamalek_shop_sign',
    { width: 2.6, height: 0.36, depth: 0.14 },
    scene
  );
  shopSign.position = new Vector3(7.1, 3.15, 2.05);
  shopSign.material = brassMat;

  // Diegetic Landmark 5: Rentable Neighborhood Shopfront (x = 9.4)
  const shopfrontAwning = MeshBuilder.CreateBox(
    'neighborhood_shopfront_awning',
    { width: 2.8, height: 0.28, depth: 1.1 },
    scene
  );
  shopfrontAwning.position = new Vector3(10.0, 2.72, 1.62);
  shopfrontAwning.rotation.x = 0.24;
  shopfrontAwning.material = emeraldAwningMat;

  const shopfrontDoor = MeshBuilder.CreateBox(
    'neighborhood_shopfront_door',
    { width: 1.25, height: 2.35, depth: 0.24 },
    scene
  );
  shopfrontDoor.position = new Vector3(9.45, 1.18, 2.05);
  shopfrontDoor.material = darkTrimMat;

  const shopfrontWin = MeshBuilder.CreateBox(
    'neighborhood_shopfront_window',
    { width: 1.35, height: 1.65, depth: 0.16 },
    scene
  );
  shopfrontWin.position = new Vector3(10.85, 1.35, 2.08);
  shopfrontWin.material = windowGlowMat;

  const shopfrontPlaque = MeshBuilder.CreateBox(
    'neighborhood_shopfront_sign',
    { width: 2.4, height: 0.34, depth: 0.14 },
    scene
  );
  shopfrontPlaque.position = new Vector3(10.0, 3.12, 2.05);
  shopfrontPlaque.material = brassMat;

  const streetLamps: PointLight[] = [];
  [-6.0, 3.2, 11.0].forEach((x, idx) => {
    const pole = MeshBuilder.CreateCylinder(
      `lampPole_${idx}`,
      { diameter: 0.12, height: 3.8 },
      scene
    );
    pole.position = new Vector3(x, 1.9, -0.9);
    pole.material = darkTrimMat;

    const globe = MeshBuilder.CreateSphere(`lampGlobe_${idx}`, { diameter: 0.38 }, scene);
    globe.position = new Vector3(x, 3.85, -0.9);
    globe.material = windowGlowMat;

    const lamp = new PointLight(`streetLamp_${idx}`, new Vector3(x, 3.6, -0.5), scene);
    lamp.diffuse = new Color3(1.0, 0.86, 0.58);
    lamp.intensity = startProfile.lampIntensity;
    lamp.range = 8.5;
    streetLamps.push(lamp);
  });

  // Phase 9 (T-37): 2D Paper-Diorama Skyline, Shuttered Windows & Vintage Posters
  attachStreetDioramaAccents(scene);

  // Layer 4 & 5: Distant Atmospheric Cairo Skyline Silhouettes
  const farMat = new StandardMaterial('farMat', scene);
  farMat.diffuseColor = new Color3(0.28, 0.3, 0.36);
  [-11, -5, 2, 9, 15].forEach((x, idx) => {
    const h = 7 + (idx % 3) * 2.4;
    const farBldg = MeshBuilder.CreateBox(
      `farBldg_${idx}`,
      { width: 5.4, height: h, depth: 2.5 },
      scene
    );
    farBldg.position = new Vector3(x, h / 2 - 0.3, 11.5);
    farBldg.material = farMat;
  });

  // Grounded 2D Characters in 3D World
  const player = createGrounded2DCharacter(scene, 'player', 'player');
  player.root.position = new Vector3(
    Math.max(STREET_MIN_X, Math.min(STREET_MAX_X, initialPosition.x)),
    0,
    SIDEWALK_Z
  );

  // Schedule-driven Street Cast (100% Data-Driven from ContentRegistry)
  const npcSpawner = createSceneNpcSpawner(
    scene,
    'street',
    initialTimeSlot,
    targetDay,
    targetMinute
  );

  const passerbyManager = createPasserbyManager(
    scene,
    'street',
    { minX: STREET_MIN_X + 1.0, maxX: STREET_MAX_X - 1.2, z: 1.15 },
    targetDay,
    initialTimeSlot,
    [
      { id: 'street_west_edge', x: STREET_MIN_X - 0.3, kind: 'edge' },
      { id: 'tram_stop', x: -5.6, kind: 'transit' },
      { id: 'building_door', x: -1.5, kind: 'door' },
      { id: 'street_salon_door', x: 1.0, kind: 'door' },
      { id: 'street_tailor_door', x: 4.85, kind: 'door' },
      { id: 'furnishings_shop', x: 6.4, kind: 'door' },
      { id: 'shopfront_door', x: 9.45, kind: 'door' },
      { id: 'street_east_edge', x: STREET_MAX_X + 0.3, kind: 'edge' },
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
      location: 'street',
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

    const picked: Mesh = pick.pickedMesh as Mesh;
    const interactableId = resolveStreetInteractableFromMesh(picked.name);
    if (interactableId) {
      const target = getInteractableById(
        interactableId,
        undefined,
        targetSlot,
        targetDay,
        targetMinute
      );
      if (!target || target.location !== 'street') return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetX = null;
        callbacks.onInteract(interactableId, pos);
      } else {
        // Walk-to-interact: walk smoothly into range, then trigger on arrival
        pendingInteractableId = interactableId;
        targetX = Math.max(STREET_MIN_X, Math.min(STREET_MAX_X, target.position.x));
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
          targetX = Math.max(STREET_MIN_X, Math.min(STREET_MAX_X, actorPos.x));
        }
      }
      return;
    }

    if (picked.name === 'sidewalk' && pick.pickedPoint) {
      pendingInteractableId = null;
      pendingPasserbyId = null;
      targetX = Math.max(STREET_MIN_X, Math.min(STREET_MAX_X, pick.pickedPoint.x));
    }
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);

    // Smoothly blend sky, fog, sun/moon, and streetlamp intensity for the active time slot
    const p = STREET_LIGHTING[targetSlot];
    const lerpFactor = Math.min(1, dt * 3.2);
    scene.clearColor = Color4Lerp(scene.clearColor, p.clearColor, lerpFactor);
    Color3.LerpToRef(scene.fogColor, p.fogColor, lerpFactor, scene.fogColor);
    scene.fogDensity += (p.fogDensity - scene.fogDensity) * lerpFactor;
    hemi.intensity += (p.hemiIntensity - hemi.intensity) * lerpFactor;
    Color3.LerpToRef(hemi.diffuse, p.hemiDiffuse, lerpFactor, hemi.diffuse);
    Color3.LerpToRef(hemi.groundColor, p.hemiGround, lerpFactor, hemi.groundColor);
    dirLight.intensity += (p.dirIntensity - dirLight.intensity) * lerpFactor;
    Color3.LerpToRef(dirLight.diffuse, p.dirDiffuse, lerpFactor, dirLight.diffuse);
    doorLamp.intensity += (p.doorLampIntensity - doorLamp.intensity) * lerpFactor;
    for (const lamp of streetLamps) {
      lamp.intensity += (p.lampIntensity - lamp.intensity) * lerpFactor;
    }
    Color3.LerpToRef(
      windowGlowMat.emissiveColor,
      p.windowEmissive,
      lerpFactor,
      windowGlowMat.emissiveColor
    );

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
        STREET_MIN_X,
        Math.min(STREET_MAX_X, player.root.position.x + activeDir * 3.8 * dt)
      );
      player.billboard.scaling.x = activeDir < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && targetX !== null) {
      const diff = targetX - player.root.position.x;
      if (Math.abs(diff) > 0.12) {
        const dir = Math.sign(diff);
        player.root.position.x += dir * Math.min(Math.abs(diff), 3.8 * dt);
        player.billboard.scaling.x = dir < 0 ? -1 : 1;
        moved = true;
      } else {
        targetX = null;
      }
    }

    if (moved) {
      walkPhase += dt * 11;
      player.billboard.position.y = 0.86 + Math.abs(Math.sin(walkPhase)) * 0.06;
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

    // Complete pending walk-to-interact once inside the interactable's radius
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
        pendingTarget.location === 'street' &&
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

    // Report discrete nearby multi-target changes (E & F) without spamming React per frame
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

    const desiredCamX = Math.max(-4.5, Math.min(7.4, player.root.position.x));
    camera.position.x += (desiredCamX - camera.position.x) * Math.min(1, dt * 4.5);
    camera.setTarget(new Vector3(camera.position.x, 1.85, 0));

    if (!simPaused) {
      tramBody.position.x += dt * 2.4;
      if (tramBody.position.x > 19) {
        tramBody.position.x = -19;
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

function Color4Lerp(
  current: { r: number; g: number; b: number; a: number },
  target: { r: number; g: number; b: number; a: number },
  t: number
) {
  current.r += (target.r - current.r) * t;
  current.g += (target.g - current.g) * t;
  current.b += (target.b - current.b) * t;
  current.a += (target.a - current.a) * t;
  return current as import('@babylonjs/core').Color4;
}
