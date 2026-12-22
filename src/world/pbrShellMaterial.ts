import {
  Color3,
  PBRMaterial,
  Scene,
  Texture,
  type BaseTexture,
} from '@babylonjs/core';

export interface PaintedShellPBRConfig {
  name: string;
  /** Full-color master Albedo texture (authored in full color for Monochrome LUT + Color toggle) */
  albedoTexture: BaseTexture;
  /** Tangent-space Normal map (crucial for rim light & relief in B&W monochrome cinema mode) */
  normalTexture?: BaseTexture;
  /** Ambient Occlusion texture (or use packed ormTexture instead to save texture fetches) */
  aoTexture?: BaseTexture;
  /** Packed ORM texture: R = Ambient Occlusion, G = Roughness, B = Metallic */
  ormTexture?: BaseTexture;
  /** Emissive mask (windows, café lanterns, tram headlamps) scaled dynamically by time of day */
  emissiveTexture?: BaseTexture;
  /** Optional height/parallax bias when normalTexture alpha channel carries height data */
  useParallaxOcclusion?: boolean;
  parallaxScaleBias?: number;
  /** Enable for 2D alpha-cutout cards (trees, balconies, characters, props) */
  alphaCutout?: boolean;
  alphaCutOff?: number;
  roughness?: number;
  metallic?: number;
  emissiveIntensity?: number;
  emissiveColor?: Color3;
  backFaceCulling?: boolean;
}

/**
 * Method A/1 Painted-Shell PBR Material factory.
 * Powers the "80% 2D Hand-Painted Art + Low-Poly 3D Architectural Shell" workflow:
 * low vertex count geometry enriched by Albedo, Normal, AO/ORM, Emissive, and optional Height maps.
 */
export function createPaintedShellPBRMaterial(
  scene: Scene,
  config: PaintedShellPBRConfig
): PBRMaterial {
  const mat = new PBRMaterial(config.name, scene);
  mat.albedoTexture = config.albedoTexture;
  mat.roughness = config.roughness ?? 0.88;
  mat.metallic = config.metallic ?? 0.04;
  mat.backFaceCulling = config.backFaceCulling ?? !config.alphaCutout;

  if (config.alphaCutout) {
    mat.albedoTexture.hasAlpha = true;
    mat.useAlphaFromAlbedoTexture = true;
    mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    mat.alphaCutOff = config.alphaCutOff ?? 0.4;
  }

  if (config.normalTexture) {
    mat.bumpTexture = config.normalTexture;
    if (config.useParallaxOcclusion) {
      mat.useParallax = true;
      mat.useParallaxOcclusion = true;
      mat.parallaxScaleBias = config.parallaxScaleBias ?? 0.04;
    }
  }

  if (config.ormTexture) {
    mat.metallicTexture = config.ormTexture;
    mat.useAmbientOcclusionFromMetallicTextureRed = true;
    mat.useRoughnessFromMetallicTextureGreen = true;
    mat.useMetallnessFromMetallicTextureBlue = true;
  } else if (config.aoTexture) {
    mat.ambientTexture = config.aoTexture;
    mat.ambientTextureStrength = 1.0;
  }

  if (config.emissiveTexture) {
    mat.emissiveTexture = config.emissiveTexture;
    mat.emissiveColor = config.emissiveColor ?? new Color3(1.0, 0.88, 0.62);
    mat.emissiveIntensity = config.emissiveIntensity ?? 0.0;
  }

  return mat;
}

/**
 * Convenience loader for standard asset-folder naming convention:
 *   /assets/<basePath>_albedo.png
 *   /assets/<basePath>_normal.png
 *   /assets/<basePath>_orm.png
 *   /assets/<basePath>_emissive.png
 */
export function loadPaintedShellTextures(
  scene: Scene,
  baseUrl: string,
  options: {
    hasNormal?: boolean;
    hasOrm?: boolean;
    hasEmissive?: boolean;
  } = {}
): {
  albedoTexture: Texture;
  normalTexture?: Texture;
  ormTexture?: Texture;
  emissiveTexture?: Texture;
} {
  const albedoTexture = new Texture(`${baseUrl}_albedo.png`, scene);
  const normalTexture = options.hasNormal
    ? new Texture(`${baseUrl}_normal.png`, scene)
    : undefined;
  const ormTexture = options.hasOrm
    ? new Texture(`${baseUrl}_orm.png`, scene)
    : undefined;
  const emissiveTexture = options.hasEmissive
    ? new Texture(`${baseUrl}_emissive.png`, scene)
    : undefined;

  return { albedoTexture, normalTexture, ormTexture, emissiveTexture };
}
