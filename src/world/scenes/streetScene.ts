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
import type { TimeSlot } from '../../sim/types';
import { STREET_LIGHTING } from '../lightingProfiles';
import {
  attachMonochromePostProcess,
  type MonochromeController,
} from '../monochromePostProcess';
import { createGrounded2DCharacter } from '../spriteFactory';

export interface StreetSceneCallbacks {
  onEnterApartment: () => void;
  onTalkAmmHassan: () => void;
  isOverlayOpen: () => boolean;
}

export interface ManagedScene {
  scene: Scene;
  setVisualMode: (monochrome: boolean) => void;
  setTimeSlot: (slot: TimeSlot) => void;
  setInputDirection: (dir: number) => void;
  triggerInteract: () => void;
  dispose: () => void;
}

export function createStreetScene(
  engine: Engine,
  initialMonochrome: boolean,
  initialTimeSlot: TimeSlot,
  callbacks: StreetSceneCallbacks
): ManagedScene {
  let targetSlot: TimeSlot = initialTimeSlot;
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
  stoneMat.diffuseColor = new Color3(0.68, 0.62, 0.53);
  stoneMat.specularColor = new Color3(0.08, 0.08, 0.08);

  const warmPlasterMat = new StandardMaterial('warmPlaster', scene);
  warmPlasterMat.diffuseColor = new Color3(0.76, 0.66, 0.52);

  const darkTrimMat = new StandardMaterial('darkTrim', scene);
  darkTrimMat.diffuseColor = new Color3(0.24, 0.19, 0.16);

  const windowGlowMat = new StandardMaterial('windowGlow', scene);
  windowGlowMat.diffuseColor = new Color3(1.0, 0.88, 0.62);
  windowGlowMat.emissiveColor = startProfile.windowEmissive.clone();

  const sidewalkMat = new StandardMaterial('sidewalkMat', scene);
  sidewalkMat.diffuseColor = new Color3(0.46, 0.43, 0.39);

  const roadMat = new StandardMaterial('roadMat', scene);
  roadMat.diffuseColor = new Color3(0.22, 0.22, 0.24);

  // Layer 2: Playable Sidewalk
  const sidewalk = MeshBuilder.CreateBox(
    'sidewalk',
    { width: 32, height: 0.22, depth: 3.6 },
    scene
  );
  sidewalk.position = new Vector3(0, -0.11, 0.5);
  sidewalk.material = sidewalkMat;

  // Layer 3: Road & Tram Tracks
  const road = MeshBuilder.CreateBox(
    'road',
    { width: 36, height: 0.1, depth: 6.5 },
    scene
  );
  road.position = new Vector3(0, -0.25, -4.4);
  road.material = roadMat;

  const railMat = new StandardMaterial('railMat', scene);
  railMat.diffuseColor = new Color3(0.6, 0.62, 0.65);
  [-3.8, -5.0].forEach((z, idx) => {
    const rail = MeshBuilder.CreateBox(
      `tramRail_${idx}`,
      { width: 36, height: 0.04, depth: 0.08 },
      scene
    );
    rail.position = new Vector3(0, -0.19, z);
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

  // Near-Side Modular 1947 Cairo Buildings
  const mainBuilding = MeshBuilder.CreateBox(
    'mainBuilding',
    { width: 9.5, height: 7.5, depth: 3.0 },
    scene
  );
  mainBuilding.position = new Vector3(-1.5, 3.75, 3.6);
  mainBuilding.material = warmPlasterMat;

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

  // Adjacent Café / Pharmacy Storefront
  const shopBuilding = MeshBuilder.CreateBox(
    'shopBuilding',
    { width: 8.5, height: 6.4, depth: 3.0 },
    scene
  );
  shopBuilding.position = new Vector3(7.6, 3.2, 3.6);
  shopBuilding.material = stoneMat;

  const awningMat = new StandardMaterial('awningMat', scene);
  awningMat.diffuseColor = new Color3(0.55, 0.2, 0.22);
  const awning = MeshBuilder.CreateBox(
    'shopAwning',
    { width: 5.2, height: 0.32, depth: 1.2 },
    scene
  );
  awning.position = new Vector3(7.2, 2.75, 1.6);
  awning.rotation.x = 0.25;
  awning.material = awningMat;

  const shopWin = MeshBuilder.CreateBox(
    'shopWindow',
    { width: 4.4, height: 1.9, depth: 0.16 },
    scene
  );
  shopWin.position = new Vector3(7.2, 1.4, 2.08);
  shopWin.material = windowGlowMat;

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
  player.root.position = new Vector3(-4.2, 0, 0.4);

  const ammHassan = createGrounded2DCharacter(scene, 'amm_hassan', 'bawab');
  ammHassan.root.position = new Vector3(0.4, 0, 0.9);

  let keyboardDir = 0;
  let mobileDir = 0;
  let targetX: number | null = null;
  let walkPhase = 0;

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
    const px = player.root.position.x;
    if (Math.abs(px - ammHassan.root.position.x) < 2.2) {
      callbacks.onTalkAmmHassan();
    } else if (Math.abs(px - buildingDoor.position.x) < 2.2) {
      callbacks.onEnterApartment();
    }
  }

  scene.onPointerObservable.add((pointerInfo) => {
    if (pointerInfo.type !== PointerEventTypes.POINTERTAP) return;
    if (callbacks.isOverlayOpen()) return;
    const pick = pointerInfo.pickInfo;
    if (!pick?.hit || !pick.pickedMesh) return;

    const picked: Mesh = pick.pickedMesh as Mesh;
    if (picked.name.startsWith('amm_hassan')) {
      callbacks.onTalkAmmHassan();
      return;
    }
    if (picked.name === 'buildingDoor') {
      callbacks.onEnterApartment();
      return;
    }
    if (picked.name === 'sidewalk' && pick.pickedPoint) {
      targetX = Math.max(-8.5, Math.min(10.5, pick.pickedPoint.x));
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
    }

    const activeDir = blocked ? 0 : keyboardDir !== 0 ? keyboardDir : mobileDir;
    let moved = false;

    if (activeDir !== 0) {
      targetX = null;
      player.root.position.x = Math.max(
        -8.5,
        Math.min(10.5, player.root.position.x + activeDir * 3.8 * dt)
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

    const desiredCamX = Math.max(-4.5, Math.min(6.5, player.root.position.x));
    camera.position.x += (desiredCamX - camera.position.x) * Math.min(1, dt * 4.5);
    camera.setTarget(new Vector3(camera.position.x, 1.85, 0));

    tramBody.position.x += dt * 2.4;
    if (tramBody.position.x > 19) {
      tramBody.position.x = -19;
    }
  });

  return {
    scene,
    setVisualMode: (mono) => monoCtrl.setEnabled(mono),
    setTimeSlot: (slot) => {
      targetSlot = slot;
    },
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
