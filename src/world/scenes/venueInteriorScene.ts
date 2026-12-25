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
import { ACTOR_WORLD_SCALE_BOUNDS } from '../../sim/actorRig';
import {
  getActiveContentRegistry,
  getLocationDef,
} from '../../sim/contentRegistry';
import {
  findNearestInteractable,
  getInteractableById,
  isWithinInteractionRange,
} from '../../sim/interactions';
import type {
  InteractableId,
  LocationId,
  Point2D,
  TimeSlot,
} from '../../sim/types';
import { attachVenueDioramaAccents } from '../dioramaAccents';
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

export interface VenueInteriorCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  isOverlayOpen: () => boolean;
}

const VENUE_MIN_X = -2.5;
const VENUE_MAX_X = 2.4;
const VENUE_MIN_Z = -1.1;
const VENUE_MAX_Z = 1.4;

function parseHexColor(hex: string | undefined, fallback: Color3): Color3 {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return Color3.FromHexString(hex);
}

/**
 * Phase 8–9 (T-33 & T-38 — Diegetic Walk-In Venues):
 * Reusable, 100% data-driven 1947 Cairo interior scene with vintage geometric tile floors,
 * tactile plaster walls, and framed Art Deco plaques for any `LocationDefinition`
 * with a `venueProfile` (Barbershops, Salons, Tailors, and Creation Studio venues).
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
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];
  const locDef = getLocationDef(locationId);
  const venueProfile = locDef?.venueProfile;
  const isTailor = venueProfile?.kind === 'tailor';

  const venueInteractables =
    getActiveContentRegistry().staticInteractables.filter(
      (i) => i.location === locationId
    );
  const exitInteractable = venueInteractables.find(
    (i) => i.action?.type === 'portal'
  );
  const serviceInteractable = venueInteractables.find(
    (i) => i.action?.type === 'open_modal'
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

  const floor = MeshBuilder.CreateBox(
    'venueFloor',
    { width: 6.8, height: 0.2, depth: 4.4 },
    scene
  );
  floor.position = new Vector3(0, -0.1, 0.35);
  const floorMat = new StandardMaterial('venueFloorMat', scene);
  const tileTex = createVintageTileTexture(
    scene,
    'venueVintageTileTex',
    '#e4dac6',
    isTailor ? '#453b34' : '#3d5154'
  );
  tileTex.uScale = 3.5;
  tileTex.vScale = 2.4;
  floorMat.diffuseTexture = tileTex;
  floorMat.specularColor = new Color3(0.14, 0.14, 0.14);
  floor.material = floorMat;

  const backWall = MeshBuilder.CreateBox(
    'venueBackWall',
    { width: 6.8, height: 3.7, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 1.75, 2.45);
  backWall.material = wallMat;

  const wainscot = MeshBuilder.CreateBox(
    'venueWainscot',
    { width: 6.7, height: 1.05, depth: 0.24 },
    scene
  );
  wainscot.position = new Vector3(0, 0.52, 2.38);
  wainscot.material = woodMat;

  // Phase 9 (T-38): Framed 1947 Cairo Art Deco wall plaques
  attachVenueDioramaAccents(scene, isTailor);

  // Decorative brass hanging lamp
  const lampShade = MeshBuilder.CreateSphere(
    'venueLampGlobe',
    { diameter: 0.36 },
    scene
  );
  lampShade.position = new Vector3(0.4, 3.15, 0.6);
  lampShade.material = brassMat;

  // Physical Exit Door (left wall)
  const exitId = exitInteractable?.id ?? 'venue_exit_door';
  const exitPos = exitInteractable?.position ?? { x: -2.4, z: -0.5 };
  const exitDoor = MeshBuilder.CreateBox(
    exitId,
    { width: 1.15, height: 2.25, depth: 0.2 },
    scene
  );
  exitDoor.position = new Vector3(exitPos.x - 0.15, 1.12, exitPos.z);
  exitDoor.rotation.y = Math.PI / 2;
  exitDoor.material = woodMat;

  // Service Station (Barber Chair + Arched Mirror OR Tailor Counter + Fabric Bolts)
  const serviceId = serviceInteractable?.id ?? 'venue_service_station';
  const servicePos = serviceInteractable?.position ?? { x: 1.2, z: 0.85 };

  const wallMirrorFrame = MeshBuilder.CreateBox(
    `${serviceId}_mirror_frame`,
    { width: 1.75, height: 1.55, depth: 0.12 },
    scene
  );
  wallMirrorFrame.position = new Vector3(servicePos.x, 1.85, 2.32);
  wallMirrorFrame.material = brassMat;

  const wallMirror = MeshBuilder.CreateBox(
    `${serviceId}_mirror`,
    { width: 1.55, height: 1.35, depth: 0.14 },
    scene
  );
  wallMirror.position = new Vector3(servicePos.x, 1.85, 2.31);
  wallMirror.material = mirrorMat;

  if (isTailor) {
    const counter = MeshBuilder.CreateBox(
      serviceId,
      { width: 2.0, height: 0.92, depth: 0.72 },
      scene
    );
    counter.position = new Vector3(servicePos.x, 0.46, servicePos.z + 0.35);
    counter.material = woodMat;

    const fabricRoll = MeshBuilder.CreateCylinder(
      `${serviceId}_fabric`,
      { diameter: 0.24, height: 0.85 },
      scene
    );
    fabricRoll.rotation.z = Math.PI / 2;
    fabricRoll.position = new Vector3(servicePos.x - 0.4, 1.05, servicePos.z + 0.35);
    fabricRoll.material = accentMat;
  } else {
    const chairBase = MeshBuilder.CreateCylinder(
      `${serviceId}_base`,
      { diameter: 0.62, height: 0.28 },
      scene
    );
    chairBase.position = new Vector3(servicePos.x, 0.14, servicePos.z + 0.25);
    chairBase.material = brassMat;

    const chairSeat = MeshBuilder.CreateBox(
      serviceId,
      { width: 0.78, height: 0.72, depth: 0.74 },
      scene
    );
    chairSeat.position = new Vector3(servicePos.x, 0.62, servicePos.z + 0.25);
    chairSeat.material = accentMat;
  }

  // Standing Host (Barber / Master Tailor) scaled strictly to ActorRigSpec height
  const hostRig = createGrounded2DCharacter(
    scene,
    `${serviceId}_host`,
    venueProfile?.hostVariant ?? 'abdo'
  );
  const hostScale = ACTOR_WORLD_SCALE_BOUNDS.defaultMaleHeightMeters / 1.72;
  hostRig.root.scaling = new Vector3(hostScale, hostScale, 1);
  hostRig.root.position = new Vector3(servicePos.x + 0.75, 0, servicePos.z + 0.55);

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
  let lastReportedNearbyId: InteractableId | null = null;
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  function resolveVenueInteractable(meshName: string): InteractableId | null {
    if (meshName === exitId || meshName.startsWith(`${exitId}_`)) {
      return exitId;
    }
    if (meshName === serviceId || meshName.startsWith(`${serviceId}_`)) {
      return serviceId;
    }
    return null;
  }

  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => {
    if (callbacks.isOverlayOpen()) return;
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 'e' || e.key === 'Enter') {
      triggerInteract();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function triggerInteract() {
    if (callbacks.isOverlayOpen()) return;
    const pos = getPlayerPos();
    const nearest = findNearestInteractable(
      locationId,
      pos,
      undefined,
      targetSlot
    );
    if (nearest) {
      pendingInteractableId = null;
      targetPos = null;
      callbacks.onInteract(nearest.id, pos);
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
      const target = getInteractableById(interactableId, undefined, targetSlot);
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
    if (!blocked && pendingInteractableId) {
      const pendingTarget = getInteractableById(
        pendingInteractableId,
        undefined,
        targetSlot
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

    const nearestId = blocked
      ? null
      : (findNearestInteractable(locationId, currentPos, undefined, targetSlot)
          ?.id ?? null);
    if (nearestId !== lastReportedNearbyId) {
      lastReportedNearbyId = nearestId;
      callbacks.onNearbyChange(nearestId, currentPos);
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
