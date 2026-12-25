import {
  Color3,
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

/**
 * Phase 9 (T-37): Attaches 2D architectural diorama accents onto the 3D Cairo street:
 * - Layered 2D paper-cutout Cairo skyline (minarets, domes, palms, clouds)
 * - Iconic teal-sage louvered wooden shuttered windows (شيش) along upper facades
 * - Hand-painted 1947 Cairo street poster plaques on limestone walls
 */
export function attachStreetDioramaAccents(scene: Scene): void {
  // 1. Layered 2D Cairo paper-cutout skyline backdrop behind the buildings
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
  skylinePlane.position = new Vector3(1.5, 6.2, 9.4);
  skylinePlane.material = skylineMat;
  skylinePlane.isPickable = false;

  // 2. Iconic 1947 Cairo louvered shuttered windows along the upper shop & apartment facades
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
    shutteredPlaneSetup(shutterPlane, pos.x, pos.y, 2.02, shutterMat);
  });

  // 3. Vintage 1947 Cairo Art Deco street poster plaques on the limestone walls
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
    shutteredPlaneSetup(plaque, p.x, p.y, 2.04, posterMat);
  });
}

function shutteredPlaneSetup(
  mesh: import('@babylonjs/core').Mesh,
  x: number,
  y: number,
  z: number,
  mat: StandardMaterial
): void {
  mesh.position = new Vector3(x, y, z);
  mesh.material = mat;
  mesh.isPickable = false;
}
