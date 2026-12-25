import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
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
}

/**
 * Phase 9 (T-38): Attaches 2D paper-diorama Cairo skyline, shuttered windows,
 * and vintage alley poster accents to the Hara Sha'biya alley scene.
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
}

/**
 * Phase 9 (T-38): Attaches framed 1947 Cairo Art Deco wall plaques inside
 * walk-in barbershops, salons, and tailors (including Creation Studio venues).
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
}
