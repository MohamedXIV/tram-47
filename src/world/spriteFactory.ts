import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core';

export interface Character2DRig {
  root: TransformNode;
  billboard: Mesh;
  shadow: Mesh;
}

function drawCharacterTexture(
  scene: Scene,
  name: string,
  variant: 'player' | 'bawab'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width: 256, height: 384 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 256, 384);

  if (variant === 'player') {
    // 1947 Cairo Effendi in classic tailored suit & burgundy tarboosh
    ctx.fillStyle = '#2d343e';
    ctx.fillRect(102, 232, 22, 126);
    ctx.fillRect(132, 232, 22, 126);

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(113, 360, 18, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(145, 360, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4c5869';
    ctx.fillRect(84, 126, 88, 114);

    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath();
    ctx.moveTo(114, 126);
    ctx.lineTo(142, 126);
    ctx.lineTo(128, 178);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#7c2d2d';
    ctx.fillRect(124, 132, 8, 42);

    ctx.fillStyle = '#dfb591';
    ctx.beginPath();
    ctx.arc(128, 92, 29, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#241c18';
    ctx.fillRect(116, 86, 6, 6);
    ctx.fillRect(134, 86, 6, 6);
    ctx.fillRect(118, 102, 20, 4);

    ctx.fillStyle = '#8b1e24';
    ctx.beginPath();
    ctx.moveTo(100, 72);
    ctx.lineTo(156, 72);
    ctx.lineTo(148, 34);
    ctx.lineTo(108, 34);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(148, 40);
    ctx.lineTo(160, 68);
    ctx.stroke();
  } else {
    // Amm Hassan (Doorman) in warm galabeya, dark vest & wrapped turban
    ctx.fillStyle = '#c8b89b';
    ctx.beginPath();
    ctx.moveTo(86, 124);
    ctx.lineTo(170, 124);
    ctx.lineTo(182, 356);
    ctx.lineTo(74, 356);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3f352e';
    ctx.fillRect(88, 124, 80, 94);

    ctx.fillStyle = '#c9976f';
    ctx.beginPath();
    ctx.arc(128, 92, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b2420';
    ctx.fillRect(116, 87, 6, 5);
    ctx.fillRect(134, 87, 6, 5);
    ctx.fillStyle = '#e5e0d8';
    ctx.fillRect(112, 102, 32, 6);

    ctx.fillStyle = '#efe8da';
    ctx.beginPath();
    ctx.ellipse(128, 60, 34, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b1e24';
    ctx.fillRect(114, 46, 28, 10);
  }

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/**
 * Creates a grounded 2D character standing in the 3D world with a soft contact shadow
 * and scene-reactive lighting (Lit StandardMaterial, not unlit).
 */
export function createGrounded2DCharacter(
  scene: Scene,
  name: string,
  variant: 'player' | 'bawab'
): Character2DRig {
  const root = new TransformNode(`${name}_root`, scene);

  const plane = MeshBuilder.CreatePlane(
    `${name}_sprite`,
    { width: 1.15, height: 1.72 },
    scene
  );
  plane.position.y = 0.86;
  plane.parent = root;

  const mat = new StandardMaterial(`${name}_mat`, scene);
  const tex = drawCharacterTexture(scene, `${name}_tex`, variant);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.specularColor = new Color3(0.05, 0.05, 0.05);
  mat.emissiveColor = new Color3(0.12, 0.11, 0.1);
  mat.backFaceCulling = false;
  plane.material = mat;

  const shadow = MeshBuilder.CreateDisc(
    `${name}_shadow`,
    { radius: 0.44, tessellation: 24 },
    scene
  );
  shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.parent = root;

  const shadowMat = new StandardMaterial(`${name}_shadow_mat`, scene);
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.alpha = 0.42;
  shadow.material = shadowMat;

  return { root, billboard: plane, shadow };
}
