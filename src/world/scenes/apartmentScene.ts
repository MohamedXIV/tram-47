import {
  Color3,
  Color4,
  DynamicTexture,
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
import type { FurnitureItem } from '../../sim/types';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';
import type { ManagedScene } from './streetScene';

export interface ApartmentCallbacks {
  onExitToStreet: () => void;
  getFurnishState: () => {
    furnishMode: boolean;
    selectedFurnitureId: FurnitureItem['id'] | null;
    furniture: FurnitureItem[];
  };
  onSelectFurniture: (id: FurnitureItem['id']) => void;
  onMoveFurniture: (id: FurnitureItem['id'], x: number, z: number) => void;
}

function createCairoTileTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('cairoTiles', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  const tile = 64;

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#cfc2ac' : '#7f7261';
      ctx.fillRect(x * tile, y * tile, tile, tile);
      ctx.strokeStyle = '#5a4f43';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * tile + 6, y * tile + 6, tile - 12, tile - 12);
    }
  }
  tex.update();
  return tex;
}

export function createApartmentScene(
  engine: Engine,
  initialMonochrome: boolean,
  callbacks: ApartmentCallbacks
): ManagedScene {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.06, 0.06, 0.08, 1);

  // Front-Facing 3/4 Room Camera (Telephoto Perspective FOV ~26 deg)
  const camera = new FreeCamera('aptCam', new Vector3(0, 6.4, -10.5), scene);
  camera.fov = 0.45;
  camera.setTarget(new Vector3(0, 0.9, 0.4));

  const monoCtrl: MonochromeController = attachMonochromePostProcess(
    camera,
    initialMonochrome
  );

  const hemi = new HemisphericLight('aptHemi', new Vector3(0, 1, -0.2), scene);
  hemi.intensity = 0.6;
  hemi.diffuse = new Color3(0.92, 0.88, 0.8);

  const roomLamp = new PointLight('roomLamp', new Vector3(0, 3.6, 0.2), scene);
  roomLamp.diffuse = new Color3(1.0, 0.87, 0.65);
  roomLamp.intensity = 1.65;
  roomLamp.range = 12;

  const floor = MeshBuilder.CreateBox(
    'aptFloor',
    { width: 7.2, height: 0.16, depth: 5.2 },
    scene
  );
  floor.position = new Vector3(0, -0.08, 0);
  const floorMat = new StandardMaterial('floorMat', scene);
  floorMat.diffuseTexture = createCairoTileTexture(scene);
  floorMat.specularColor = new Color3(0.12, 0.12, 0.12);
  floor.material = floorMat;

  const wallMat = new StandardMaterial('wallMat', scene);
  wallMat.diffuseColor = new Color3(0.8, 0.74, 0.63);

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
  winMat.emissiveColor = new Color3(0.75, 0.82, 0.92);
  const windowPane = MeshBuilder.CreateBox(
    'aptWindow',
    { width: 1.8, height: 2.1, depth: 0.1 },
    scene
  );
  windowPane.position = new Vector3(0, 2.1, 2.52);
  windowPane.material = winMat;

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
    { width: 0.56, height: 0.4, depth: 0.34 },
    scene
  );
  radioBox.position.y = 0.92;
  radioBox.parent = radioRoot;
  radioBox.material = radioMat;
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

  const player = createGrounded2DCharacter(scene, 'apt_player', 'player');
  player.root.position = new Vector3(-1.4, 0, -0.6);

  let mobileDir = 0;
  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 'e') {
      triggerInteract();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function triggerInteract() {
    if (Vector3.Distance(player.root.position, exitDoor.position) < 2.2) {
      callbacks.onExitToStreet();
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;
    const mesh: Mesh = pick.pickedMesh as Mesh;

    if (mesh.name === 'exitDoor') {
      callbacks.onExitToStreet();
      return;
    }

    const { furnishMode, selectedFurnitureId } = callbacks.getFurnishState();
    if (!furnishMode) return;

    if (mesh.name.startsWith('furniture_radio_table')) {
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

    if (mesh.name === 'aptFloor' && pick.pickedPoint && selectedFurnitureId) {
      const snappedX = Math.max(-2.6, Math.min(1.6, Math.round(pick.pickedPoint.x / 0.4) * 0.4));
      const snappedZ = Math.max(-1.6, Math.min(1.8, Math.round(pick.pickedPoint.z / 0.4) * 0.4));
      callbacks.onMoveFurniture(selectedFurnitureId, snappedX, snappedZ);
    }
  });

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);

    const { furniture } = callbacks.getFurnishState();
    for (const item of furniture) {
      const node = furnitureNodes.get(item.id);
      if (node) {
        node.position.x += (item.x - node.position.x) * Math.min(1, dt * 10);
        node.position.z += (item.z - node.position.z) * Math.min(1, dt * 10);
      }
    }

    let dx = mobileDir;
    let dz = 0;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    if (keys.has('w') || keys.has('arrowup')) dz += 1;
    if (keys.has('s') || keys.has('arrowdown')) dz -= 1;

    if (dx !== 0 || dz !== 0) {
      player.root.position.x = Math.max(
        -2.9,
        Math.min(1.6, player.root.position.x + dx * 3.0 * dt)
      );
      player.root.position.z = Math.max(
        -1.9,
        Math.min(1.8, player.root.position.z + dz * 3.0 * dt)
      );
      if (dx !== 0) player.billboard.scaling.x = dx < 0 ? -1 : 1;
    }
  });

  return {
    scene,
    setVisualMode: (mono) => monoCtrl.setEnabled(mono),
    setInputDirection: (dir) => {
      mobileDir = dir;
    },
    triggerInteract,
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      scene.dispose();
    },
  };
}
