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
  getActiveContentRegistry,
  getLocationDef,
} from '../../sim/contentRegistry';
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
  LocationId,
  NpcId,
  NpcLiveRuntimeState,
  Point2D,
  TimeSlot,
} from '../../sim/types';
import { attachVenueDioramaAccents } from '../dioramaAccents';
import { APARTMENT_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import {
  createSceneNpcSpawner,
  resolveSceneNpcInteractableFromMesh,
} from '../sceneNpcSpawner';
import { createGrounded2DCharacter } from '../spriteFactory';
import {
  createVintageTileTexture,
  createWarmPlasterTexture,
} from '../textureFactory';
import type { ManagedScene } from './streetScene';

export interface VenueInteriorCallbacks {
  initialDay?: number;
  initialMinuteOfDay?: number;
  getNpcRuntimeStates?: () => Record<NpcId, NpcLiveRuntimeState>;
  getPendingProactivePrompt?: () => ProactivePrompt | null;
  onProactiveArrived?: (npcId: NpcId, position: Point2D) => void;
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  isOverlayOpen: () => boolean;
  isSimulationPaused?: () => boolean;
  getConversingSpeakerId?: () => string | null;
}

const VENUE_MIN_X = -2.6;
const VENUE_MAX_X = 2.6;
const VENUE_MIN_Z = -1.2;
const VENUE_MAX_Z = 1.4;

function parseHexColor(hex: string | undefined, fallback: Color3): Color3 {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return Color3.FromHexString(hex);
}

/**
 * Universal 100% Data-Driven 1947 Cairo Interior Scene for ALL enterable shops,
 * barbershops, tailor ateliers, showrooms, bookshops, and ministry/press/accounting offices.
 *
 * Zero static fake mannequins: mounts `createSceneNpcSpawner` so real living NPCs
 * with homes, weekly schedules, and conversations inhabit the interior and offer services
 * cleanly through natural dialogue.
 */
export function createVenueInteriorScene(
  engine: Engine,
  locationId: LocationId,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: VenueInteriorCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  let targetDay: number = callbacks.initialDay ?? 1;
  let targetMinute: number = callbacks.initialMinuteOfDay ?? 450;
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];
  const locDef = getLocationDef(locationId);
  const venueProfile = locDef?.venueProfile;
  const kind = venueProfile?.kind ?? 'barber';
  const isTailor = kind === 'tailor';
  const isOffice =
    kind === 'office_archives' ||
    kind === 'office_accounts' ||
    kind === 'office_press';

  const venueInteractables =
    getActiveContentRegistry().staticInteractables.filter(
      (i) => i.location === locationId
    );
  const doorInteractables = venueInteractables.filter(
    (i) => i.action?.type === 'portal' || i.action?.type === 'open_transit_map'
  );
  const bedInteractables = venueInteractables.filter(
    (i) => i.kind === 'bed' || i.action?.type === 'sleep_rest'
  );

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  const camera = new FreeCamera(
    'venueCam',
    new Vector3(0, 3.9, -10.8),
    scene
  );
  camera.fov = 0.42;
  camera.setTarget(new Vector3(0, 1.15, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight(
    'venueHemi',
    new Vector3(0, 1, -0.3),
    scene
  );
  hemi.intensity = Math.max(0.75, startProfile.hemiIntensity);
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const lampLight = new PointLight(
    'venueLamp',
    new Vector3(0.4, 3.0, 0.6),
    scene
  );
  lampLight.diffuse = new Color3(1.0, 0.87, 0.62);
  lampLight.intensity = Math.max(0.75, startProfile.roomLampIntensity);
  lampLight.range = 10;

  const wallMat = new StandardMaterial('venueWallMat', scene);
  const wallTex = createWarmPlasterTexture(
    scene,
    'venueWallPlasterTex',
    venueProfile?.wallTone ?? '#e4d6be'
  );
  wallTex.uScale = 2;
  wallTex.vScale = 1.2;
  wallMat.diffuseTexture = wallTex;
  wallMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const accentMat = new StandardMaterial('venueAccentMat', scene);
  accentMat.diffuseColor = parseHexColor(
    venueProfile?.accentTone,
    new Color3(0.45, 0.22, 0.18)
  );

  const woodMat = new StandardMaterial('venueWoodMat', scene);
  woodMat.diffuseColor = new Color3(0.32, 0.2, 0.13);

  const brassMat = new StandardMaterial('venueBrassMat', scene);
  brassMat.diffuseColor = new Color3(0.84, 0.69, 0.35);

  const mirrorMat = new StandardMaterial('venueMirrorMat', scene);
  mirrorMat.diffuseColor = new Color3(0.76, 0.82, 0.85);
  mirrorMat.emissiveColor = new Color3(0.14, 0.16, 0.18);

  const bankerGreenMat = new StandardMaterial('venueBankerGreenMat', scene);
  bankerGreenMat.diffuseColor = new Color3(0.14, 0.44, 0.28);
  bankerGreenMat.emissiveColor = new Color3(0.06, 0.22, 0.12);

  const paperMat = new StandardMaterial('venuePaperMat', scene);
  paperMat.diffuseColor = new Color3(0.92, 0.88, 0.78);

  const floor = MeshBuilder.CreateBox(
    'venueFloor',
    { width: 7.2, height: 0.2, depth: 4.6 },
    scene
  );
  floor.position = new Vector3(0, -0.1, 0.35);
  const floorMat = new StandardMaterial('venueFloorMat', scene);
  const tileTex = createVintageTileTexture(
    scene,
    'venueVintageTileTex',
    '#e4dac6',
    isOffice ? '#3c454f' : isTailor ? '#453b34' : '#3d5154'
  );
  tileTex.uScale = 3.5;
  tileTex.vScale = 2.4;
  floorMat.diffuseTexture = tileTex;
  floorMat.specularColor = new Color3(0.14, 0.14, 0.14);
  floor.material = floorMat;

  const backWall = MeshBuilder.CreateBox(
    'venueBackWall',
    { width: 7.2, height: 3.7, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 1.75, 2.5);
  backWall.material = wallMat;

  const wainscot = MeshBuilder.CreateBox(
    'venueWainscot',
    { width: 7.1, height: 1.05, depth: 0.24 },
    scene
  );
  wainscot.position = new Vector3(0, 0.52, 2.42);
  wainscot.material = woodMat;

  attachVenueDioramaAccents(scene, isTailor || isOffice);

  // Decorative brass hanging lamp
  const lampShade = MeshBuilder.CreateSphere(
    'venueLampGlobe',
    { diameter: 0.36 },
    scene
  );
  lampShade.position = new Vector3(0.4, 3.15, 0.6);
  lampShade.material = brassMat;

  // Physical Doors (all portal / transit-map interactables in this interior, e.g. exit + guest room door)
  if (doorInteractables.length > 0) {
    doorInteractables.forEach((doorDef) => {
      const isRightWall = doorDef.position.x > 0;
      const doorX = isRightWall
        ? Math.min(3.45, Math.max(2.95, doorDef.position.x + 0.12))
        : Math.max(-3.45, Math.min(-2.95, doorDef.position.x - 0.12));
      const doorMesh = MeshBuilder.CreateBox(
        doorDef.id,
        { width: 1.15, height: 2.25, depth: 0.2 },
        scene
      );
      doorMesh.position = new Vector3(doorX, 1.12, doorDef.position.z);
      doorMesh.rotation.y = Math.PI / 2;
      doorMesh.material = woodMat;

      const doorHandle = MeshBuilder.CreateSphere(
        `${doorDef.id}_knob`,
        { diameter: 0.11 },
        scene
      );
      doorHandle.position = new Vector3(
        isRightWall ? doorX - 0.12 : doorX + 0.12,
        1.05,
        doorDef.position.z + 0.35
      );
      doorHandle.material = brassMat;
    });
  } else {
    const fallbackDoor = MeshBuilder.CreateBox(
      'venue_exit_door',
      { width: 1.15, height: 2.25, depth: 0.2 },
      scene
    );
    fallbackDoor.position = new Vector3(-3.35, 1.12, 0.5);
    fallbackDoor.rotation.y = Math.PI / 2;
    fallbackDoor.material = woodMat;
  }

  // Clickable Beds (e.g. pension_guest_bed in venue_hara_pension_room)
  bedInteractables.forEach((bedDef) => {
    const bedFrame = MeshBuilder.CreateBox(
      bedDef.id,
      { width: 1.85, height: 0.42, depth: 1.12 },
      scene
    );
    bedFrame.position = new Vector3(bedDef.position.x, 0.26, bedDef.position.z);
    bedFrame.material = woodMat;

    const mattress = MeshBuilder.CreateBox(
      `${bedDef.id}_mattress`,
      { width: 1.72, height: 0.22, depth: 1.0 },
      scene
    );
    mattress.position = new Vector3(bedDef.position.x, 0.56, bedDef.position.z);
    mattress.material = paperMat;

    const blanket = MeshBuilder.CreateBox(
      `${bedDef.id}_blanket`,
      { width: 1.1, height: 0.24, depth: 1.02 },
      scene
    );
    blanket.position = new Vector3(
      bedDef.position.x + 0.28,
      0.57,
      bedDef.position.z
    );
    blanket.material = accentMat;

    const headboard = MeshBuilder.CreateBox(
      `${bedDef.id}_headboard`,
      { width: 0.12, height: 1.08, depth: 1.14 },
      scene
    );
    headboard.position = new Vector3(
      bedDef.position.x - 0.9,
      0.58,
      bedDef.position.z
    );
    headboard.material = brassMat;
  });

  // Tailored 1947 interior furnishings by VenueInteriorKind (non-blocking atmospheric setpieces)
  if (kind === 'pension_lobby') {
    // 1947 Cairo Pension Reception Counter, Wall Key Rack & Waiting Armchair
    const receptionDesk = MeshBuilder.CreateBox(
      'pensionReceptionDesk',
      { width: 2.2, height: 1.0, depth: 0.72 },
      scene
    );
    receptionDesk.position = new Vector3(0.45, 0.5, 1.45);
    receptionDesk.material = woodMat;

    const guestLedger = MeshBuilder.CreateBox(
      'pensionLedger',
      { width: 0.45, height: 0.08, depth: 0.34 },
      scene
    );
    guestLedger.position = new Vector3(0.35, 1.04, 1.38);
    guestLedger.material = paperMat;

    const keyBoard = MeshBuilder.CreateBox(
      'pensionKeyBoard',
      { width: 1.4, height: 0.9, depth: 0.1 },
      scene
    );
    keyBoard.position = new Vector3(0.45, 1.95, 2.38);
    keyBoard.material = accentMat;

    const lobbyRug = MeshBuilder.CreateBox(
      'pensionLobbyRug',
      { width: 3.0, height: 0.04, depth: 1.6 },
      scene
    );
    lobbyRug.position = new Vector3(-0.3, 0.02, 0.45);
    lobbyRug.material = accentMat;

    const waitingChair = MeshBuilder.CreateBox(
      'pensionWaitingChair',
      { width: 0.85, height: 0.78, depth: 0.78 },
      scene
    );
    waitingChair.position = new Vector3(-1.65, 0.39, 1.75);
    waitingChair.material = accentMat;
  } else if (kind === 'pension_room') {
    // Cozy 1947 Pension Guest Room: Bedside Table, Lamp, Wardrobe & Small Rug
    const nightStand = MeshBuilder.CreateBox(
      'pensionNightStand',
      { width: 0.56, height: 0.62, depth: 0.52 },
      scene
    );
    nightStand.position = new Vector3(0.65, 0.31, 1.65);
    nightStand.material = woodMat;

    const roomWardrobe = MeshBuilder.CreateBox(
      'pensionWardrobe',
      { width: 1.15, height: 2.15, depth: 0.6 },
      scene
    );
    roomWardrobe.position = new Vector3(-1.35, 1.08, 2.05);
    roomWardrobe.material = woodMat;

    const roomRug = MeshBuilder.CreateBox(
      'pensionRoomRug',
      { width: 2.4, height: 0.04, depth: 1.5 },
      scene
    );
    roomRug.position = new Vector3(-0.1, 0.02, 0.55);
    roomRug.material = accentMat;
  } else if (kind === 'npc_home') {
    // Warm 1947 Cairo Private Parlor: Carpet, Divan Sofa, Tea Table & Bookshelf/Cabinet
    const homeRug = MeshBuilder.CreateBox(
      'npcHomeRug',
      { width: 3.4, height: 0.04, depth: 1.9 },
      scene
    );
    homeRug.position = new Vector3(0.25, 0.02, 0.65);
    homeRug.material = accentMat;

    const homeDivan = MeshBuilder.CreateBox(
      'npcHomeDivan',
      { width: 2.05, height: 0.78, depth: 0.85 },
      scene
    );
    homeDivan.position = new Vector3(0.4, 0.39, 1.85);
    homeDivan.material = accentMat;

    const teaTable = MeshBuilder.CreateBox(
      'npcHomeTeaTable',
      { width: 0.95, height: 0.48, depth: 0.62 },
      scene
    );
    teaTable.position = new Vector3(0.4, 0.24, 0.95);
    teaTable.material = woodMat;

    const teaTray = MeshBuilder.CreateCylinder(
      'npcHomeTeaTray',
      { diameter: 0.38, height: 0.05 },
      scene
    );
    teaTray.position = new Vector3(0.4, 0.51, 0.95);
    teaTray.material = brassMat;

    const homeBookcase = MeshBuilder.CreateBox(
      'npcHomeBookcase',
      { width: 1.2, height: 2.15, depth: 0.42 },
      scene
    );
    homeBookcase.position = new Vector3(-1.55, 1.08, 2.15);
    homeBookcase.material = woodMat;
  } else if (isOffice) {
    // Ministry / Accounting / Press Desk + Banker's Lamp + Tall Archive Cabinets
    const mainDesk = MeshBuilder.CreateBox(
      'officeMainDesk',
      { width: 2.2, height: 0.82, depth: 0.88 },
      scene
    );
    mainDesk.position = new Vector3(1.1, 0.41, 0.72);
    mainDesk.material = woodMat;

    const dossierStack = MeshBuilder.CreateBox(
      'officeDossierStack',
      { width: 0.46, height: 0.18, depth: 0.34 },
      scene
    );
    dossierStack.position = new Vector3(0.75, 0.91, 0.68);
    dossierStack.material = paperMat;

    const bankerLamp = MeshBuilder.CreateBox(
      'officeBankerLamp',
      { width: 0.28, height: 0.16, depth: 0.18 },
      scene
    );
    bankerLamp.position = new Vector3(1.55, 1.02, 0.62);
    bankerLamp.material = bankerGreenMat;

    [-1.4, -0.1, 1.2].forEach((x, idx) => {
      const cabinet = MeshBuilder.CreateBox(
        `officeCabinet_${idx}`,
        { width: 1.0, height: 2.2, depth: 0.48 },
        scene
      );
      cabinet.position = new Vector3(x, 1.1, 2.15);
      cabinet.material = idx === 1 ? accentMat : woodMat;
    });
  } else if (kind === 'furnishings') {
    // Zamalek Furnishings Showroom: velvet armchair, gramophone pedestal & parlor rug
    const displayRug = MeshBuilder.CreateBox(
      'showroomRug',
      { width: 3.4, height: 0.04, depth: 2.0 },
      scene
    );
    displayRug.position = new Vector3(0.8, 0.02, 0.8);
    displayRug.material = accentMat;

    const displaySettee = MeshBuilder.CreateBox(
      'showroomSettee',
      { width: 1.85, height: 0.88, depth: 0.82 },
      scene
    );
    displaySettee.position = new Vector3(0.9, 0.44, 1.65);
    displaySettee.material = accentMat;

    const gramophoneStand = MeshBuilder.CreateBox(
      'showroomGramoStand',
      { width: 0.75, height: 0.85, depth: 0.65 },
      scene
    );
    gramophoneStand.position = new Vector3(-0.9, 0.425, 1.65);
    gramophoneStand.material = woodMat;

    const gramophoneHorn = MeshBuilder.CreateCylinder(
      'showroomGramoHorn',
      { diameterTop: 0.5, diameterBottom: 0.08, height: 0.48 },
      scene
    );
    gramophoneHorn.position = new Vector3(-0.9, 1.1, 1.65);
    gramophoneHorn.rotation.z = -0.35;
    gramophoneHorn.material = brassMat;
  } else if (kind === 'shopfront') {
    // Cairo Books & Gramophone Shopfront: Walnut Bookcases & Listening Counter
    const shopCounter = MeshBuilder.CreateBox(
      'bookshopCounter',
      { width: 2.2, height: 0.92, depth: 0.7 },
      scene
    );
    shopCounter.position = new Vector3(1.0, 0.46, 0.95);
    shopCounter.material = woodMat;

    [-1.4, 0.2, 1.8].forEach((x, idx) => {
      const shelf = MeshBuilder.CreateBox(
        `bookShelf_${idx}`,
        { width: 1.25, height: 2.3, depth: 0.36 },
        scene
      );
      shelf.position = new Vector3(x, 1.15, 2.2);
      shelf.material = woodMat;
    });
  } else if (isTailor) {
    const wallMirrorFrame = MeshBuilder.CreateBox(
      'tailor_mirror_frame',
      { width: 1.75, height: 1.55, depth: 0.12 },
      scene
    );
    wallMirrorFrame.position = new Vector3(1.15, 1.85, 2.34);
    wallMirrorFrame.material = brassMat;

    const wallMirror = MeshBuilder.CreateBox(
      'tailor_mirror',
      { width: 1.55, height: 1.35, depth: 0.14 },
      scene
    );
    wallMirror.position = new Vector3(1.15, 1.85, 2.33);
    wallMirror.material = mirrorMat;

    const counter = MeshBuilder.CreateBox(
      'tailor_counter',
      { width: 2.0, height: 0.92, depth: 0.72 },
      scene
    );
    counter.position = new Vector3(1.15, 0.46, 1.15);
    counter.material = woodMat;

    const fabricRoll = MeshBuilder.CreateCylinder(
      'tailor_fabric',
      { diameter: 0.24, height: 0.85 },
      scene
    );
    fabricRoll.rotation.z = Math.PI / 2;
    fabricRoll.position = new Vector3(0.75, 1.05, 1.15);
    fabricRoll.material = accentMat;
  } else {
    // Barber & Salon: Arched brass mirror + classic barber chair
    const wallMirrorFrame = MeshBuilder.CreateBox(
      'barber_mirror_frame',
      { width: 1.75, height: 1.55, depth: 0.12 },
      scene
    );
    wallMirrorFrame.position = new Vector3(1.15, 1.85, 2.34);
    wallMirrorFrame.material = brassMat;

    const wallMirror = MeshBuilder.CreateBox(
      'barber_mirror',
      { width: 1.55, height: 1.35, depth: 0.14 },
      scene
    );
    wallMirror.position = new Vector3(1.15, 1.85, 2.33);
    wallMirror.material = mirrorMat;

    const chairBase = MeshBuilder.CreateCylinder(
      'barber_chair_base',
      { diameter: 0.62, height: 0.28 },
      scene
    );
    chairBase.position = new Vector3(1.15, 0.14, 1.1);
    chairBase.material = brassMat;

    const chairSeat = MeshBuilder.CreateBox(
      'barber_chair_seat',
      { width: 0.78, height: 0.72, depth: 0.74 },
      scene
    );
    chairSeat.position = new Vector3(1.15, 0.62, 1.1);
    chairSeat.material = accentMat;
  }

  // Real Living Staff / Colleague NPCs spawned dynamically by schedule (ZERO fake mannequins!)
  const npcSpawner = createSceneNpcSpawner(
    scene,
    locationId,
    initialTimeSlot,
    targetDay,
    targetMinute
  );

  // Player character
  const player = createGrounded2DCharacter(scene, 'venue_player', 'player');
  player.root.position = new Vector3(
    Math.max(VENUE_MIN_X, Math.min(VENUE_MAX_X, initialPosition.x)),
    0,
    Math.max(VENUE_MIN_Z, Math.min(VENUE_MAX_Z, initialPosition.z))
  );

  let keyboardDirX = 0;
  let keyboardDirZ = 0;
  let mobileDir = 0;
  let targetPos: Point2D | null = null;
  let pendingInteractableId: InteractableId | null = null;
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  function resolveVenueInteractable(meshName: string): InteractableId | null {
    const npcId = resolveSceneNpcInteractableFromMesh(meshName);
    if (npcId) return npcId;
    for (const def of venueInteractables) {
      if (meshName === def.id || meshName.startsWith(`${def.id}_`)) {
        return def.id;
      }
    }
    return null;
  }

  let lastReportedTargetsSig = '';

  const computeNearbyTargets = (pos: Point2D): NearbyInteractionTarget[] =>
    rankNearbyInteractionTargets({
      location: locationId,
      playerPosition: pos,
      timeSlot: targetSlot,
      day: targetDay,
      minuteOfDay: targetMinute,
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
    const interactableId = resolveVenueInteractable(picked.name);
    if (interactableId) {
      const target = getInteractableById(
        interactableId,
        undefined,
        targetSlot,
        targetDay,
        targetMinute
      );
      if (!target || target.location !== locationId) return;
      const pos = getPlayerPos();
      if (isWithinInteractionRange(pos, target)) {
        pendingInteractableId = null;
        targetPos = null;
        callbacks.onInteract(interactableId, pos);
      } else {
        pendingInteractableId = interactableId;
        targetPos = {
          x: Math.max(VENUE_MIN_X, Math.min(VENUE_MAX_X, target.position.x)),
          z: Math.max(VENUE_MIN_Z, Math.min(VENUE_MAX_Z, target.position.z)),
        };
      }
      return;
    }

    if (picked.name === 'venueFloor' && pick.pickedPoint) {
      pendingInteractableId = null;
      targetPos = {
        x: Math.max(VENUE_MIN_X, Math.min(VENUE_MAX_X, pick.pickedPoint.x)),
        z: Math.max(VENUE_MIN_Z, Math.min(VENUE_MAX_Z, pick.pickedPoint.z)),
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
    hemi.intensity += (Math.max(0.75, p.hemiIntensity) - hemi.intensity) * lf;
    Color3.LerpToRef(hemi.diffuse, p.hemiDiffuse, lf, hemi.diffuse);
    lampLight.intensity +=
      (Math.max(0.75, p.roomLampIntensity) - lampLight.intensity) * lf;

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

    const activeDirX = blocked
      ? 0
      : keyboardDirX !== 0
        ? keyboardDirX
        : mobileDir;
    const activeDirZ = blocked ? 0 : keyboardDirZ;
    let moved = false;

    if (activeDirX !== 0 || activeDirZ !== 0) {
      targetPos = null;
      pendingInteractableId = null;
      const len = Math.hypot(activeDirX, activeDirZ) || 1;
      player.root.position.x = Math.max(
        VENUE_MIN_X,
        Math.min(VENUE_MAX_X, player.root.position.x + (activeDirX / len) * 3.0 * dt)
      );
      player.root.position.z = Math.max(
        VENUE_MIN_Z,
        Math.min(VENUE_MAX_Z, player.root.position.z + (activeDirZ / len) * 2.6 * dt)
      );
      if (activeDirX !== 0) {
        player.billboard.scaling.x = activeDirX < 0 ? -1 : 1;
      }
      moved = true;
    } else if (!blocked && targetPos !== null) {
      const dx = targetPos.x - player.root.position.x;
      const dz = targetPos.z - player.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.12) {
        const step = Math.min(dist, 3.0 * dt);
        player.root.position.x += (dx / dist) * step;
        player.root.position.z += (dz / dist) * step;
        if (Math.abs(dx) > 0.05) {
          player.billboard.scaling.x = dx < 0 ? -1 : 1;
        }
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
    const simPaused = callbacks.isSimulationPaused?.() ?? blocked;
    const conversingSpeakerId = callbacks.getConversingSpeakerId?.() ?? null;
    const pendingPrompt = blocked
      ? null
      : (callbacks.getPendingProactivePrompt?.() ?? null);
    const runtimeStates = callbacks.getNpcRuntimeStates?.() ?? {};

    npcSpawner.updateAutonomousMovement(
      dt,
      runtimeStates,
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
        pendingTarget.location === locationId &&
        isWithinInteractionRange(currentPos, pendingTarget)
      ) {
        const idToTrigger = pendingInteractableId;
        pendingInteractableId = null;
        targetPos = null;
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
      npcSpawner.sync(slot, targetDay, targetMinute);
    },
    setDay: (day) => {
      targetDay = day;
      npcSpawner.sync(targetSlot, day, targetMinute);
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
      scene.dispose();
    },
  };
}
