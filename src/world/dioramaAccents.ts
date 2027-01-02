import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { hydrateSceneModularKit } from './modularKitPlacements';
import {
  createCairoSkylineTexture,
  createShutteredWindowTexture,
  createVintagePosterTexture,
} from './textureFactory';

function placeAccentPlane(
  mesh: Mesh,
  x: number,
  y: number,
  z: number,
  mat: StandardMaterial
): void {
  mesh.position = new Vector3(x, y, z);
  mesh.material = mat;
  mesh.isPickable = false;
}

/**
 * Phase 9 (T-37): Attaches 2D architectural diorama accents onto the 3D Cairo street:
 * - Layered 2D paper-cutout Cairo skyline (minarets, domes, palms, clouds)
 * - Iconic teal-sage louvered wooden shuttered windows (شيش) along upper facades
 * - Hand-painted 1947 Cairo street poster plaques on limestone walls
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachStreetDioramaAccents(scene: Scene): void {
  const skylineMat = new StandardMaterial('cairoSkylineMat', scene);
  const skylineTex = createCairoSkylineTexture(scene, 'streetCairoSkylineTex');
  skylineMat.diffuseTexture = skylineTex;
  skylineMat.useAlphaFromDiffuseTexture = true;
  skylineMat.specularColor = Color3.Black();
  skylineMat.emissiveColor = new Color3(0.28, 0.24, 0.2);
  skylineMat.backFaceCulling = false;

  const skylinePlane = MeshBuilder.CreatePlane(
    'cairoSkylineBackdrop',
    { width: 42, height: 14 },
    scene
  );
  placeAccentPlane(skylinePlane, 1.5, 6.2, 9.4, skylineMat);

  const shutterMat = new StandardMaterial('shutteredWindowMat', scene);
  const shutterTex = createShutteredWindowTexture(scene, 'streetShutterTex');
  shutterMat.diffuseTexture = shutterTex;
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.12, 0.11, 0.1);
  shutterMat.backFaceCulling = false;

  const upperWindowPositions: ReadonlyArray<{ x: number; y: number }> = [
    { x: -5.4, y: 4.7 },
    { x: 5.1, y: 4.55 },
    { x: 7.4, y: 4.55 },
    { x: 9.8, y: 4.55 },
    { x: 12.0, y: 4.55 },
  ];

  upperWindowPositions.forEach((pos, idx) => {
    const shutterPlane = MeshBuilder.CreatePlane(
      `shutteredWin_${idx}`,
      { width: 1.48, height: 2.15 },
      scene
    );
    placeAccentPlane(shutterPlane, pos.x, pos.y, 2.02, shutterMat);
  });

  const posters: ReadonlyArray<{
    x: number;
    y: number;
    variant: 'cinema' | 'opera' | 'tram';
  }> = [
    { x: -3.2, y: 1.85, variant: 'cinema' },
    { x: 2.55, y: 1.82, variant: 'opera' },
    { x: 8.65, y: 1.85, variant: 'tram' },
  ];

  posters.forEach((p, idx) => {
    const posterMat = new StandardMaterial(`vintagePosterMat_${idx}`, scene);
    posterMat.diffuseTexture = createVintagePosterTexture(
      scene,
      `streetPosterTex_${idx}`,
      p.variant
    );
    posterMat.specularColor = new Color3(0.05, 0.05, 0.05);
    posterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
    posterMat.backFaceCulling = false;

    const plaque = MeshBuilder.CreatePlane(
      `streetPoster_${idx}`,
      { width: 0.68, height: 1.0 },
      scene
    );
    placeAccentPlane(plaque, p.x, p.y, 2.04, posterMat);
  });

  void hydrateSceneModularKit(scene, 'street');
}

/**
 * Phase 9 (T-38): Attaches 2D paper-diorama Cairo skyline, shuttered windows,
 * and vintage alley poster accents to the Hara Sha'biya alley scene.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachHaraDioramaAccents(scene: Scene): void {
  const skylineMat = new StandardMaterial('haraSkylineMat', scene);
  skylineMat.diffuseTexture = createCairoSkylineTexture(scene, 'haraSkylineTex');
  skylineMat.useAlphaFromDiffuseTexture = true;
  skylineMat.specularColor = Color3.Black();
  skylineMat.emissiveColor = new Color3(0.24, 0.2, 0.16);
  skylineMat.backFaceCulling = false;

  const skylinePlane = MeshBuilder.CreatePlane(
    'haraSkylineBackdrop',
    { width: 24, height: 9 },
    scene
  );
  placeAccentPlane(skylinePlane, 0.5, 5.4, 5.2, skylineMat);

  const shutterMat = new StandardMaterial('haraShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'haraShutterTex',
    '#4f7d76'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  shutterMat.backFaceCulling = false;

  [-2.6, 1.1, 4.1].forEach((x, idx) => {
    const win = MeshBuilder.CreatePlane(
      `haraShutteredWin_${idx}`,
      { width: 1.05, height: 1.55 },
      scene
    );
    placeAccentPlane(win, x, 3.3, 1.68, shutterMat);
  });

  const posterMat = new StandardMaterial('haraPosterMat', scene);
  posterMat.diffuseTexture = createVintagePosterTexture(
    scene,
    'haraPosterTex',
    'cinema'
  );
  posterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  posterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  posterMat.backFaceCulling = false;

  const poster = MeshBuilder.CreatePlane(
    'haraVintagePoster',
    { width: 0.56, height: 0.82 },
    scene
  );
  placeAccentPlane(poster, -0.45, 1.75, 1.66, posterMat);

  void hydrateSceneModularKit(scene, 'hara_alley');
}

/**
 * Phase 9 (T-38): Attaches framed 1947 Cairo Art Deco wall plaques inside
 * walk-in barbershops, salons, and tailors (including Creation Studio venues).
 * Phase 10 (T-43): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachVenueDioramaAccents(
  scene: Scene,
  isTailor: boolean
): void {
  const specs: ReadonlyArray<{
    x: number;
    variant: 'cinema' | 'opera' | 'tram';
  }> = [
    { x: -1.85, variant: isTailor ? 'opera' : 'cinema' },
    { x: -0.65, variant: isTailor ? 'cinema' : 'tram' },
  ];

  specs.forEach((item, idx) => {
    const mat = new StandardMaterial(`venuePosterMat_${idx}`, scene);
    mat.diffuseTexture = createVintagePosterTexture(
      scene,
      `venuePosterTex_${idx}`,
      item.variant
    );
    mat.specularColor = new Color3(0.05, 0.05, 0.05);
    mat.emissiveColor = new Color3(0.1, 0.09, 0.08);
    mat.backFaceCulling = false;

    const plaque = MeshBuilder.CreatePlane(
      `venueFramedPoster_${idx}`,
      { width: 0.62, height: 0.9 },
      scene
    );
    placeAccentPlane(plaque, item.x, 1.92, 2.32, mat);
  });

  void hydrateSceneModularKit(scene, 'venue_interior');
}

/**
 * Phase 9 (T-39): Attaches framed 1947 Cairo wall prints and louvered window
 * trim to the Tier 2 Downtown Apartment interior.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachApartmentDioramaAccents(scene: Scene): void {
  const shutterMat = new StandardMaterial('aptShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'aptShutterTex',
    '#4d7e77'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  shutterMat.backFaceCulling = false;

  const shutterFrame = MeshBuilder.CreatePlane(
    'aptWindowShutters',
    { width: 2.05, height: 2.3 },
    scene
  );
  placeAccentPlane(shutterFrame, 0, 2.1, 2.45, shutterMat);

  const prints: ReadonlyArray<{ x: number; variant: 'cinema' | 'opera' }> = [
    { x: -2.1, variant: 'cinema' },
    { x: 2.05, variant: 'opera' },
  ];

  prints.forEach((item, idx) => {
    const mat = new StandardMaterial(`aptArtMat_${idx}`, scene);
    mat.diffuseTexture = createVintagePosterTexture(
      scene,
      `aptArtTex_${idx}`,
      item.variant
    );
    mat.specularColor = new Color3(0.05, 0.05, 0.05);
    mat.emissiveColor = new Color3(0.09, 0.08, 0.07);
    mat.backFaceCulling = false;

    const frame = MeshBuilder.CreatePlane(
      `aptFramedArt_${idx}`,
      { width: 0.64, height: 0.92 },
      scene
    );
    placeAccentPlane(frame, item.x, 2.15, 2.53, mat);
  });

  void hydrateSceneModularKit(scene, 'apartment');
}

/**
 * Phase 9 (T-39): Attaches 2D louvered stairwell window trim and a vintage
 * Cairo tram schedule plaque on the building staircase landing.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachStaircaseDioramaAccents(scene: Scene): void {
  const shutterMat = new StandardMaterial('stairShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'stairShutterTex',
    '#4c7a74'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  shutterMat.backFaceCulling = false;

  const winFrame = MeshBuilder.CreatePlane(
    'stairWindowShutters',
    { width: 1.65, height: 2.15 },
    scene
  );
  placeAccentPlane(winFrame, 0.15, 2.25, 2.07, shutterMat);

  const noticeMat = new StandardMaterial('stairNoticeMat', scene);
  noticeMat.diffuseTexture = createVintagePosterTexture(
    scene,
    'stairNoticeTex',
    'tram'
  );
  noticeMat.specularColor = new Color3(0.05, 0.05, 0.05);
  noticeMat.emissiveColor = new Color3(0.09, 0.08, 0.07);
  noticeMat.backFaceCulling = false;

  const notice = MeshBuilder.CreatePlane(
    'stairTramNotice',
    { width: 0.58, height: 0.84 },
    scene
  );
  placeAccentPlane(notice, -1.65, 2.25, 2.12, noticeMat);

  void hydrateSceneModularKit(scene, 'staircase');
}

/**
 * Phase 9 (T-39): Attaches a small teal-shuttered rooftop window and a vintage
 * Cairo cinema print to the Tier 1 Hara rooftop room.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachHaraRoomDioramaAccents(scene: Scene): void {
  const shutterMat = new StandardMaterial('haraRoomShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'haraRoomShutterTex',
    '#4f7d76'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  shutterMat.backFaceCulling = false;

  const win = MeshBuilder.CreatePlane(
    'haraRoomWindow',
    { width: 1.15, height: 1.45 },
    scene
  );
  placeAccentPlane(win, -0.1, 2.05, 2.18, shutterMat);

  const posterMat = new StandardMaterial('haraRoomPosterMat', scene);
  posterMat.diffuseTexture = createVintagePosterTexture(
    scene,
    'haraRoomPosterTex',
    'cinema'
  );
  posterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  posterMat.emissiveColor = new Color3(0.09, 0.08, 0.07);
  posterMat.backFaceCulling = false;

  const poster = MeshBuilder.CreatePlane(
    'haraRoomPoster',
    { width: 0.52, height: 0.76 },
    scene
  );
  placeAccentPlane(poster, 1.85, 1.9, 2.18, posterMat);

  void hydrateSceneModularKit(scene, 'hara_room');
}

/**
 * Phase 9 (T-39): Attaches a 2D paper-cutout Cairo skyline backdrop and upper
 * shuttered windows to the Tier 3 Garden City / Zamalek Villa Garden.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachVillaGardenDioramaAccents(scene: Scene): void {
  const skylineMat = new StandardMaterial('villaSkylineMat', scene);
  skylineMat.diffuseTexture = createCairoSkylineTexture(scene, 'villaSkylineTex');
  skylineMat.useAlphaFromDiffuseTexture = true;
  skylineMat.specularColor = Color3.Black();
  skylineMat.emissiveColor = new Color3(0.28, 0.24, 0.2);
  skylineMat.backFaceCulling = false;

  const skyline = MeshBuilder.CreatePlane(
    'villaSkylineBackdrop',
    { width: 28, height: 10 },
    scene
  );
  placeAccentPlane(skyline, 0.5, 6.4, 7.4, skylineMat);

  const shutterMat = new StandardMaterial('villaShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'villaShutterTex',
    '#43736b'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.11, 0.1, 0.09);
  shutterMat.backFaceCulling = false;

  [0.35, 4.05].forEach((x, idx) => {
    const win = MeshBuilder.CreatePlane(
      `villaUpperWin_${idx}`,
      { width: 1.28, height: 1.85 },
      scene
    );
    placeAccentPlane(win, x, 4.15, 1.68, shutterMat);
  });

  void hydrateSceneModularKit(scene, 'villa_garden');
}

/**
 * Phase 9 (T-39): Attaches tall shuttered French windows and framed 1947 Cairo
 * Art Deco paintings inside the Tier 3 Villa Salon.
 * Phase 10 (T-41): Hydrates registered Blender 5.2.4 LTS `.glb` modules when deployed.
 */
export function attachVillaSalonDioramaAccents(scene: Scene): void {
  const shutterMat = new StandardMaterial('villaSalonShutterMat', scene);
  shutterMat.diffuseTexture = createShutteredWindowTexture(
    scene,
    'villaSalonShutterTex',
    '#43736b'
  );
  shutterMat.useAlphaFromDiffuseTexture = true;
  shutterMat.specularColor = new Color3(0.05, 0.05, 0.05);
  shutterMat.emissiveColor = new Color3(0.1, 0.09, 0.08);
  shutterMat.backFaceCulling = false;

  const frenchWin = MeshBuilder.CreatePlane(
    'villaSalonFrenchWindow',
    { width: 1.75, height: 2.35 },
    scene
  );
  placeAccentPlane(frenchWin, 0, 2.2, 2.68, shutterMat);

  const frames: ReadonlyArray<{ x: number; variant: 'opera' | 'cinema' }> = [
    { x: -2.35, variant: 'opera' },
    { x: 2.35, variant: 'cinema' },
  ];

  frames.forEach((item, idx) => {
    const mat = new StandardMaterial(`villaSalonArtMat_${idx}`, scene);
    mat.diffuseTexture = createVintagePosterTexture(
      scene,
      `villaSalonArtTex_${idx}`,
      item.variant
    );
    mat.specularColor = new Color3(0.05, 0.05, 0.05);
    mat.emissiveColor = new Color3(0.09, 0.08, 0.07);
    mat.backFaceCulling = false;

    const frame = MeshBuilder.CreatePlane(
      `villaSalonArt_${idx}`,
      { width: 0.72, height: 1.02 },
      scene
    );
    placeAccentPlane(frame, item.x, 2.25, 2.68, mat);
  });

  void hydrateSceneModularKit(scene, 'villa_salon');
}
