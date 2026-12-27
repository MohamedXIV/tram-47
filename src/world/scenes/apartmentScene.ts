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
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import {
  getInteractableById,
  getNearbyTargetsSignature,
  isWithinInteractionRange,
  rankNearbyInteractionTargets,
  type NearbyInteractionTarget,
} from '../../sim/interactions';
import type {
  FurnitureItem,
  InteractableId,
  Point2D,
  TimeSlot,
} from '../../sim/types';
import { attachApartmentDioramaAccents } from '../dioramaAccents';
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

export interface ApartmentCallbacks {
  onInteract: (id: InteractableId, position: Point2D) => void;
  onNearbyChange: (id: InteractableId | null, position: Point2D) => void;
  onNearbyTargetsChange?: (
    targets: NearbyInteractionTarget[],
    position: Point2D
  ) => void;
  isOverlayOpen: () => boolean;
  getFurnishState: () => {
    furnishMode: boolean;
    selectedFurnitureId: FurnitureItem['id'] | null;
    furniture: FurnitureItem[];
  };
  onSelectFurniture: (id: FurnitureItem['id']) => void;
  onMoveFurniture: (id: FurnitureItem['id'], x: number, z: number) => void;
}

const APT_MIN_X = -2.9;
const APT_MAX_X = 1.6;
const APT_MIN_Z = -1.9;
const APT_MAX_Z = 1.8;

function clampAptPosition(pos: Point2D): Point2D {
  return {
    x: Math.max(APT_MIN_X, Math.min(APT_MAX_X, pos.x)),
    z: Math.max(APT_MIN_Z, Math.min(APT_MAX_Z, pos.z)),
  };
}

export function createApartmentScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  initialPosition: Point2D,
  callbacks: ApartmentCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
  const startProfile = APARTMENT_LIGHTING[initialTimeSlot];

  const scene = new Scene(engine);
  scene.clearColor = startProfile.clearColor.clone();

  // Front-Facing 3/4 Room Camera (Telephoto Perspective FOV ~26 deg)
  const camera = new FreeCamera('aptCam', new Vector3(0, 6.4, -10.5), scene);
  camera.fov = 0.45;
  camera.setTarget(new Vector3(0, 0.9, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('aptHemi', new Vector3(0, 1, -0.2), scene);
  hemi.intensity = startProfile.hemiIntensity;
  hemi.diffuse = startProfile.hemiDiffuse.clone();

  const roomLamp = new PointLight('roomLamp', new Vector3(0, 3.6, 0.2), scene);
  roomLamp.diffuse = startProfile.roomLampDiffuse.clone();
  roomLamp.intensity = startProfile.roomLampIntensity;
  roomLamp.range = 12;

  const floor = MeshBuilder.CreateBox(
    'aptFloor',
    { width: 7.2, height: 0.16, depth: 5.2 },
    scene
  );
  floor.position = new Vector3(0, -0.08, 0);
  const floorMat = new StandardMaterial('floorMat', scene);
  floorMat.diffuseTexture = createVintageTileTexture(
    scene,
    'aptCairoTiles',
    '#d8cab4',
    '#6d5e4e'
  );
  floorMat.specularColor = new Color3(0.12, 0.12, 0.12);
  floor.material = floorMat;

  const wallMat = new StandardMaterial('wallMat', scene);
  wallMat.diffuseTexture = createWarmPlasterTexture(
    scene,
    'aptWallPlaster',
    '#e0d0b4'
  );
  wallMat.specularColor = new Color3(0.06, 0.06, 0.06);

  const backWall = MeshBuilder.CreateBox(
    'backWall',
    { width: 7.4, height: 3.8, depth: 0.2 },
    scene
  );
  backWall.position = new Vector3(0, 1.9, 2.65);
  backWall.material = wallMat;

  const leftWall = MeshBuilder.CreateBox(
    'leftWall',
    { width: 0.2, height: 3.8, depth: 5.4 },
    scene
  );
  leftWall.position = new Vector3(-3.65, 1.9, 0);
  leftWall.material = wallMat;

  const rightWall = MeshBuilder.CreateBox(
    'rightWall',
    { width: 0.2, height: 3.8, depth: 5.4 },
    scene
  );
  rightWall.position = new Vector3(3.65, 1.9, 0);
  rightWall.material = wallMat;

  const winMat = new StandardMaterial('aptWinMat', scene);
  winMat.emissiveColor = startProfile.windowEmissive.clone();
  const windowPane = MeshBuilder.CreateBox(
    'aptWindow',
    { width: 1.8, height: 2.1, depth: 0.1 },
    scene
  );
  windowPane.position = new Vector3(0, 2.1, 2.52);
  windowPane.material = winMat;

  // Phase 9 (T-39): Framed 1947 Cairo prints & louvered window shutters
  attachApartmentDioramaAccents(scene);

  const woodMat = new StandardMaterial('woodMat', scene);
  woodMat.diffuseColor = new Color3(0.36, 0.23, 0.16);

  const exitDoor = MeshBuilder.CreateBox(
    'exitDoor',
    { width: 0.16, height: 2.4, depth: 1.25 },
    scene
  );
  exitDoor.position = new Vector3(-3.5, 1.2, -0.8);
  exitDoor.material = woodMat;

  const bedFrame = MeshBuilder.CreateBox(
    'bedFrame',
    { width: 1.5, height: 0.52, depth: 2.2 },
    scene
  );
  bedFrame.position = new Vector3(2.6, 0.26, 1.2);
  bedFrame.material = woodMat;

  const blanketMat = new StandardMaterial('blanketMat', scene);
  blanketMat.diffuseColor = new Color3(0.55, 0.34, 0.32);
  const mattress = MeshBuilder.CreateBox(
    'mattress',
    { width: 1.4, height: 0.26, depth: 2.05 },
    scene
  );
  mattress.position = new Vector3(2.6, 0.62, 1.2);
  mattress.material = blanketMat;

  const furnitureNodes = new Map<FurnitureItem['id'], TransformNode>();

  const radioRoot = new TransformNode('furniture_radio_table', scene);
  const table = MeshBuilder.CreateBox(
    'furniture_radio_table_mesh',
    { width: 0.95, height: 0.72, depth: 0.65 },
    scene
  );
  table.position.y = 0.36;
  table.parent = radioRoot;
  table.material = woodMat;

  const radioMat = new StandardMaterial('radioMat', scene);
  radioMat.diffuseColor = new Color3(0.45, 0.28, 0.15);
  const radioBox = MeshBuilder.CreateBox(
    'furniture_radio_table_box',
    { width: 0.44, height: 0.38, depth: 0.32 },
    scene
  );
  radioBox.position = new Vector3(-0.18, 0.91, 0);
  radioBox.parent = radioRoot;
  radioBox.material = radioMat;

  // Folded 1947 morning newspaper resting on the radio table (tracks table position)
  const paperMat = new StandardMaterial('aptPaperMat', scene);
  paperMat.diffuseColor = new Color3(0.93, 0.88, 0.77);
  const paperMesh = MeshBuilder.CreateBox(
    'apt_newspaper_mesh',
    { width: 0.32, height: 0.04, depth: 0.42 },
    scene
  );
  paperMesh.position = new Vector3(0.24, 0.74, 0.02);
  paperMesh.rotation.y = 0.18;
  paperMesh.parent = radioRoot;
  paperMesh.material = paperMat;
  furnitureNodes.set('radio_table', radioRoot);

  const chairRoot = new TransformNode('furniture_armchair', scene);
  const velvetMat = new StandardMaterial('velvetMat', scene);
  velvetMat.diffuseColor = new Color3(0.24, 0.42, 0.36);
  const seat = MeshBuilder.CreateBox(
    'furniture_armchair_seat',
    { width: 0.95, height: 0.46, depth: 0.85 },
    scene
  );
  seat.position.y = 0.23;
  seat.parent = chairRoot;
  seat.material = velvetMat;

  const backrest = MeshBuilder.CreateBox(
    'furniture_armchair_back',
    { width: 0.95, height: 0.65, depth: 0.22 },
    scene
  );
  backrest.position = new Vector3(0, 0.74, 0.32);
  backrest.parent = chairRoot;
  backrest.material = velvetMat;
  furnitureNodes.set('armchair', chairRoot);

  const rugRoot = new TransformNode('furniture_rug', scene);
  const rugMat = new StandardMaterial('rugMat', scene);
  rugMat.diffuseColor = new Color3(0.58, 0.22, 0.22);
  const rugMesh = MeshBuilder.CreateBox(
    'furniture_rug_mesh',
    { width: 2.4, height: 0.03, depth: 1.65 },
    scene
  );
  rugMesh.position.y = 0.015;
  rugMesh.parent = rugRoot;
  rugMesh.material = rugMat;
  furnitureNodes.set('rug', rugRoot);

  // Purchasable Item 1: Warm Brass Floor Lamp
  const brassMat = new StandardMaterial('brassMat', scene);
  brassMat.diffuseColor = new Color3(0.8, 0.65, 0.3);
  brassMat.specularColor = new Color3(0.45, 0.38, 0.2);

  const shadeMat = new StandardMaterial('shadeMat', scene);
  shadeMat.diffuseColor = new Color3(0.95, 0.86, 0.66);
  shadeMat.emissiveColor = new Color3(0.55, 0.42, 0.22);

  const lampRoot = new TransformNode('furniture_brass_lamp', scene);
  const lampBase = MeshBuilder.CreateCylinder(
    'furniture_brass_lamp_base',
    { diameter: 0.42, height: 0.08 },
    scene
  );
  lampBase.position.y = 0.04;
  lampBase.parent = lampRoot;
  lampBase.material = brassMat;

  const lampPole = MeshBuilder.CreateCylinder(
    'furniture_brass_lamp_pole',
    { diameter: 0.06, height: 1.45 },
    scene
  );
  lampPole.position.y = 0.78;
  lampPole.parent = lampRoot;
  lampPole.material = brassMat;

  const lampShade = MeshBuilder.CreateCylinder(
    'furniture_brass_lamp_shade',
    { diameterTop: 0.28, diameterBottom: 0.56, height: 0.36 },
    scene
  );
  lampShade.position.y = 1.56;
  lampShade.parent = lampRoot;
  lampShade.material = shadeMat;

  const floorLampLight = new PointLight(
    'furniture_brass_lamp_light',
    new Vector3(0, 1.5, 0),
    scene
  );
  floorLampLight.parent = lampRoot;
  floorLampLight.diffuse = new Color3(1.0, 0.84, 0.52);
  floorLampLight.intensity = 0.9;
  floorLampLight.range = 4.5;
  lampRoot.setEnabled(false);
  furnitureNodes.set('brass_lamp', lampRoot);

  // Purchasable Item 2: Beechwood Bookshelf
  const shelfRoot = new TransformNode('furniture_bookshelf', scene);
  const shelfBody = MeshBuilder.CreateBox(
    'furniture_bookshelf_body',
    { width: 1.15, height: 1.75, depth: 0.38 },
    scene
  );
  shelfBody.position.y = 0.875;
  shelfBody.parent = shelfRoot;
  shelfBody.material = woodMat;

  const bookColors = [
    new Color3(0.58, 0.2, 0.22),
    new Color3(0.22, 0.38, 0.32),
    new Color3(0.25, 0.32, 0.52),
  ];
  [0.52, 0.96, 1.4].forEach((y, rowIdx) => {
    const bookRow = MeshBuilder.CreateBox(
      `furniture_bookshelf_row_${rowIdx}`,
      { width: 0.95, height: 0.24, depth: 0.32 },
      scene
    );
    bookRow.position = new Vector3(0, y, -0.04);
    bookRow.parent = shelfRoot;
    const bMat = new StandardMaterial(`bookMat_${rowIdx}`, scene);
    bMat.diffuseColor = bookColors[rowIdx];
    bookRow.material = bMat;
  });
  shelfRoot.setEnabled(false);
  furnitureNodes.set('bookshelf', shelfRoot);

  // Purchasable Item 3: Brass-Horn Gramophone
  const gramRoot = new TransformNode('furniture_gramophone', scene);
  const gramStand = MeshBuilder.CreateBox(
    'furniture_gramophone_stand',
    { width: 0.68, height: 0.68, depth: 0.58 },
    scene
  );
  gramStand.position.y = 0.34;
  gramStand.parent = gramRoot;
  gramStand.material = woodMat;

  const gramBox = MeshBuilder.CreateBox(
    'furniture_gramophone_box',
    { width: 0.48, height: 0.24, depth: 0.44 },
    scene
  );
  gramBox.position.y = 0.8;
  gramBox.parent = gramRoot;
  gramBox.material = radioMat;

  const gramHorn = MeshBuilder.CreateCylinder(
    'furniture_gramophone_horn',
    { diameterTop: 0.5, diameterBottom: 0.08, height: 0.44 },
    scene
  );
  gramHorn.position = new Vector3(0.06, 1.15, -0.02);
  gramHorn.rotation.z = -0.35;
  gramHorn.parent = gramRoot;
  gramHorn.material = brassMat;
  gramRoot.setEnabled(false);
  furnitureNodes.set('gramophone', gramRoot);

  // Immediately place furniture at saved coordinates on scene mount
  for (const item of callbacks.getFurnishState().furniture) {
    const node = furnitureNodes.get(item.id);
    if (node) {
      node.setEnabled(true);
      node.position.x = item.x;
      node.position.z = item.z;
    }
  }

  const startPos = clampAptPosition(initialPosition);
  const player = createGrounded2DCharacter(scene, 'apt_player', 'player');
  player.root.position = new Vector3(startPos.x, 0, startPos.z);

  let mobileDir = 0;
  let targetPos: Point2D | null = null;
  let pendingInteractableId: InteractableId | null = null;
  let lastReportedTargetsSig = '';
  let walkPhase = 0;

  const getPlayerPos = (): Point2D => ({
    x: player.root.position.x,
    z: player.root.position.z,
  });

  const computeNearbyTargets = (
    pos: Point2D,
    furniture: readonly FurnitureItem[]
  ): NearbyInteractionTarget[] =>
    rankNearbyInteractionTargets({
      location: 'apartment',
      playerPosition: pos,
      furniture,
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
    const { furnishMode, furniture } = callbacks.getFurnishState();
    if (furnishMode) return;
    const pos = getPlayerPos();
    const chosen = computeNearbyTargets(pos, furniture)[slotIndex];
    if (chosen && chosen.kind === 'interactable') {
      pendingInteractableId = null;
      targetPos = null;
      callbacks.onInteract(chosen.id, pos);
    }
  }

  function requestWalkOrInteract(id: InteractableId) {
    const { furniture } = callbacks.getFurnishState();
    const target = getInteractableById(id, furniture);
    if (!target) return;
    const pos = getPlayerPos();
    if (isWithinInteractionRange(pos, target)) {
      pendingInteractableId = null;
      targetPos = null;
      callbacks.onInteract(id, pos);
    } else {
      pendingInteractableId = id;
      targetPos = clampAptPosition(target.position);
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    if (callbacks.isOverlayOpen()) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;
    const mesh: Mesh = pick.pickedMesh as Mesh;

    const { furnishMode, selectedFurnitureId } = callbacks.getFurnishState();

    if (furnishMode) {
      if (mesh.name.startsWith('furniture_radio_table') || mesh.name === 'apt_newspaper_mesh') {
        callbacks.onSelectFurniture('radio_table');
        return;
      }
      if (mesh.name.startsWith('furniture_armchair')) {
        callbacks.onSelectFurniture('armchair');
        return;
      }
      if (mesh.name.startsWith('furniture_rug')) {
        callbacks.onSelectFurniture('rug');
        return;
      }
      if (mesh.name.startsWith('furniture_brass_lamp')) {
        callbacks.onSelectFurniture('brass_lamp');
        return;
      }
      if (mesh.name.startsWith('furniture_bookshelf')) {
        callbacks.onSelectFurniture('bookshelf');
        return;
      }
      if (mesh.name.startsWith('furniture_gramophone')) {
        callbacks.onSelectFurniture('gramophone');
        return;
      }
      if (mesh.name === 'aptFloor' && pick.pickedPoint && selectedFurnitureId) {
        const snappedX = Math.max(-2.6, Math.min(1.6, Math.round(pick.pickedPoint.x / 0.4) * 0.4));
        const snappedZ = Math.max(-1.6, Math.min(1.8, Math.round(pick.pickedPoint.z / 0.4) * 0.4));
        callbacks.onMoveFurniture(selectedFurnitureId, snappedX, snappedZ);
      }
      return;
    }

    // Standard exploration mode: walk-to-interact with door, bed, or newspaper table
    if (mesh.name === 'exitDoor') {
      requestWalkOrInteract('apt_exit_door');
      return;
    }
    if (mesh.name === 'bedFrame' || mesh.name === 'mattress') {
      requestWalkOrInteract('apt_bed');
      return;
    }
    if (mesh.name === 'apt_newspaper_mesh' || mesh.name.startsWith('furniture_radio_table')) {
      requestWalkOrInteract('apt_newspaper_table');
      return;
    }
    if (mesh.name === 'aptFloor' && pick.pickedPoint) {
      pendingInteractableId = null;
      targetPos = clampAptPosition({
        x: pick.pickedPoint.x,
        z: pick.pickedPoint.z,
      });
    }
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);

    // Smoothly blend room lamp and window daylight across the 5 time slots
    const p = APARTMENT_LIGHTING[targetSlot];
    const lf = Math.min(1, dt * 3.2);
    scene.clearColor.r += (p.clearColor.r - scene.clearColor.r) * lf;
    scene.clearColor.g += (p.clearColor.g - scene.clearColor.g) * lf;
    scene.clearColor.b += (p.clearColor.b - scene.clearColor.b) * lf;
    hemi.intensity += (p.hemiIntensity - hemi.intensity) * lf;
    Color3.LerpToRef(hemi.diffuse, p.hemiDiffuse, lf, hemi.diffuse);
    roomLamp.intensity += (p.roomLampIntensity - roomLamp.intensity) * lf;
    Color3.LerpToRef(roomLamp.diffuse, p.roomLampDiffuse, lf, roomLamp.diffuse);
    Color3.LerpToRef(winMat.emissiveColor, p.windowEmissive, lf, winMat.emissiveColor);

    const { furnishMode, furniture } = callbacks.getFurnishState();
    const ownedSet = new Set(furniture.map((f) => f.id));
    furnitureNodes.forEach((node, id) => {
      node.setEnabled(ownedSet.has(id));
    });
    for (const item of furniture) {
      const node = furnitureNodes.get(item.id);
      if (node) {
        node.position.x += (item.x - node.position.x) * Math.min(1, dt * 10);
        node.position.z += (item.z - node.position.z) * Math.min(1, dt * 10);
      }
    }

    const blocked = callbacks.isOverlayOpen();
    let dx = blocked ? 0 : mobileDir;
    let dz = 0;
    if (!blocked) {
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (keys.has('w') || keys.has('arrowup')) dz += 1;
      if (keys.has('s') || keys.has('arrowdown')) dz -= 1;
    } else {
      keys.clear();
      mobileDir = 0;
      targetPos = null;
      pendingInteractableId = null;
    }

    let moved = false;

    if (dx !== 0 || dz !== 0) {
      targetPos = null;
      pendingInteractableId = null;
      player.root.position.x = Math.max(
        APT_MIN_X,
        Math.min(APT_MAX_X, player.root.position.x + dx * 3.0 * dt)
      );
      player.root.position.z = Math.max(
        APT_MIN_Z,
        Math.min(APT_MAX_Z, player.root.position.z + dz * 3.0 * dt)
      );
      if (dx !== 0) player.billboard.scaling.x = dx < 0 ? -1 : 1;
      moved = true;
    } else if (!blocked && !furnishMode && targetPos !== null) {
      const diffX = targetPos.x - player.root.position.x;
      const diffZ = targetPos.z - player.root.position.z;
      const dist = Math.hypot(diffX, diffZ);
      if (dist > 0.12) {
        const step = Math.min(dist, 3.0 * dt);
        player.root.position.x += (diffX / dist) * step;
        player.root.position.z += (diffZ / dist) * step;
        if (Math.abs(diffX) > 0.05) {
          player.billboard.scaling.x = diffX < 0 ? -1 : 1;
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

    if (!blocked && !furnishMode && pendingInteractableId) {
      const pendingTarget = getInteractableById(pendingInteractableId, furniture);
      if (pendingTarget && isWithinInteractionRange(currentPos, pendingTarget)) {
        const idToTrigger = pendingInteractableId;
        pendingInteractableId = null;
        targetPos = null;
        callbacks.onInteract(idToTrigger, currentPos);
      }
    }

    const targets =
      blocked || furnishMode ? [] : computeNearbyTargets(currentPos, furniture);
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
