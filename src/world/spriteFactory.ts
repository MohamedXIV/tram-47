import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
} from '@babylonjs/core';
import type { ActorRigTints } from '../sim/actorRig';
import {
  createModularCharacterRig,
  type ModularCharacterRig,
  type ModularSpritesheetLayout,
} from './modularCharacterRig';
import type { ResolvedPlayerVisuals } from '../sim/rules';
import { createPaintedShellPBRMaterial } from './pbrShellMaterial';
import type { SpringBoneConfig } from './springBone';

const SPRITE_W = 512;
const SPRITE_H = 768;
const INK_OUTLINE = '#241a15';

const DEFAULT_PLAYER_VISUALS: ResolvedPlayerVisuals = {
  equippedBySlot: {},
  bodyStyle: 'effendi_suit',
  headStyle: 'classic',
  hatStyle: 'tarboosh_classic',
  hasSilverCane: false,
  hasMonocle: false,
  visualKey: 'effendi_suit|classic|tarboosh_classic',
};

let currentPlayerVisuals: ResolvedPlayerVisuals = DEFAULT_PLAYER_VISUALS;
const playerVisualListeners = new Set<(visuals: ResolvedPlayerVisuals) => void>();

/**
 * Broadcasts updated player RulePack visuals (body attire, grooming, tarboosh, cane, monocle)
 * to any active 3D scene player rig in real time.
 */
export function setGlobalPlayerVisuals(visuals: ResolvedPlayerVisuals): void {
  if (visuals.visualKey === currentPlayerVisuals.visualKey) return;
  currentPlayerVisuals = visuals;
  for (const listener of playerVisualListeners) {
    listener(visuals);
  }
}

function fillAndStroke(
  ctx: CanvasRenderingContext2D,
  fill: string | CanvasGradient,
  stroke = INK_OUTLINE,
  lineWidth = 3
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawSculptedFace(
  ctx: CanvasRenderingContext2D,
  opts: {
    skinBase: string;
    skinShadow: string;
    hairColor: string;
    isFemale: boolean;
    mustacheStyle: 'none' | 'thin' | 'classic' | 'full';
    lipColor: string;
    hasPearls?: boolean;
  }
): void {
  const cx = 256;

  // Tapered neck
  const neckGrad = ctx.createLinearGradient(cx - 18, 228, cx + 18, 272);
  neckGrad.addColorStop(0, opts.skinShadow);
  neckGrad.addColorStop(0.5, opts.skinBase);
  neckGrad.addColorStop(1, opts.skinShadow);
  ctx.beginPath();
  ctx.moveTo(cx - 14, 232);
  ctx.lineTo(cx + 14, 232);
  ctx.lineTo(cx + 17, 270);
  ctx.quadraticCurveTo(cx, 280, cx - 17, 270);
  ctx.closePath();
  fillAndStroke(ctx, neckGrad, '#7e593d', 2);

  // Under-chin shadow
  ctx.fillStyle = opts.skinShadow;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(cx, 240, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Ears
  ctx.beginPath();
  ctx.ellipse(cx - 35, 198, 6, 10, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, opts.skinBase, '#7e593d', 2);
  ctx.beginPath();
  ctx.ellipse(cx + 35, 198, 6, 10, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, opts.skinBase, '#7e593d', 2);

  if (opts.hasPearls) {
    ctx.fillStyle = '#fbf6ec';
    ctx.strokeStyle = '#c4b193';
    ctx.lineWidth = 1.5;
    for (const ex of [cx - 36, cx + 36]) {
      ctx.beginPath();
      ctx.ellipse(ex, 211, 3.6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Sculpted oval face (6-head Golden-Age Cairo proportions)
  const faceGrad = ctx.createLinearGradient(cx - 36, 152, cx + 36, 242);
  faceGrad.addColorStop(0, opts.skinBase);
  faceGrad.addColorStop(0.74, opts.skinBase);
  faceGrad.addColorStop(1, opts.skinShadow);
  ctx.beginPath();
  ctx.moveTo(cx - 34, 184);
  ctx.quadraticCurveTo(cx - 34, 150, cx, 150);
  ctx.quadraticCurveTo(cx + 34, 150, cx + 34, 184);
  ctx.quadraticCurveTo(cx + 33, 218, cx + 16, 234);
  ctx.quadraticCurveTo(cx, 244, cx - 16, 234);
  ctx.quadraticCurveTo(cx - 33, 218, cx - 34, 184);
  ctx.closePath();
  fillAndStroke(ctx, faceGrad, '#7b563c', 2.4);

  // Soft warm cheek blush
  ctx.fillStyle = 'rgba(208, 114, 102, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx - 19, 206, 10, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 19, 206, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = opts.hairColor;
  ctx.lineWidth = opts.isFemale ? 2.8 : 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 24, 182);
  ctx.quadraticCurveTo(cx - 15, 177, cx - 6, 181);
  ctx.moveTo(cx + 6, 181);
  ctx.quadraticCurveTo(cx + 15, 177, cx + 24, 182);
  ctx.stroke();

  // Almond eyes with warm brown iris + cinema catchlight
  for (const dir of [-1, 1]) {
    const ex = cx + dir * 15;
    ctx.fillStyle = '#fbf8f2';
    ctx.beginPath();
    ctx.moveTo(ex - 8, 192);
    ctx.quadraticCurveTo(ex, 186.5, ex + 8, 192);
    ctx.quadraticCurveTo(ex, 197, ex - 8, 192);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#382218';
    ctx.beginPath();
    ctx.arc(ex, 192, 4.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#140d09';
    ctx.beginPath();
    ctx.arc(ex, 192, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.4, 190.4, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1a120e';
    ctx.lineWidth = opts.isFemale ? 2.6 : 2.1;
    ctx.beginPath();
    ctx.moveTo(ex - 8.5, 191.5);
    ctx.quadraticCurveTo(ex, 185.8, ex + 8.5, 191.5);
    ctx.stroke();
  }

  // Subtle nose bridge
  ctx.strokeStyle = '#9e704f';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(cx, 190);
  ctx.lineTo(cx - 1.5, 206);
  ctx.quadraticCurveTo(cx, 209, cx + 3.5, 207);
  ctx.stroke();

  // Mustache
  if (opts.mustacheStyle === 'thin') {
    ctx.strokeStyle = opts.hairColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 16, 216);
    ctx.quadraticCurveTo(cx - 7, 212, cx, 215);
    ctx.quadraticCurveTo(cx + 7, 212, cx + 16, 216);
    ctx.stroke();
  } else if (opts.mustacheStyle === 'classic') {
    ctx.strokeStyle = opts.hairColor;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(cx - 17, 216);
    ctx.quadraticCurveTo(cx, 212, cx + 17, 216);
    ctx.stroke();
  } else if (opts.mustacheStyle === 'full') {
    ctx.fillStyle = opts.hairColor;
    ctx.beginPath();
    ctx.moveTo(cx - 21, 217);
    ctx.quadraticCurveTo(cx - 10, 210, cx, 214);
    ctx.quadraticCurveTo(cx + 10, 210, cx + 21, 217);
    ctx.quadraticCurveTo(cx + 10, 222, cx, 219);
    ctx.quadraticCurveTo(cx - 10, 222, cx - 21, 217);
    ctx.closePath();
    ctx.fill();
  }

  // Warm sculpted smile
  ctx.strokeStyle = opts.lipColor;
  ctx.lineWidth = opts.isFemale ? 3.8 : 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - 13, 224);
  ctx.quadraticCurveTo(cx, 231, cx + 13, 224);
  ctx.stroke();
}

function drawTarboosh(
  ctx: CanvasRenderingContext2D,
  velvet: boolean
): void {
  const cx = 256;
  const topY = velvet ? 82 : 90;
  const grad = ctx.createLinearGradient(cx - 38, topY, cx + 38, 162);
  grad.addColorStop(0, velvet ? '#5d0d15' : '#73161d');
  grad.addColorStop(0.48, velvet ? '#9e1c28' : '#a3242d');
  grad.addColorStop(1, velvet ? '#4d0a11' : '#5e1117');

  ctx.beginPath();
  ctx.moveTo(cx - 36, 162);
  ctx.quadraticCurveTo(cx, 168, cx + 36, 162);
  ctx.lineTo(cx + 29, topY);
  ctx.quadraticCurveTo(cx, topY - 6, cx - 29, topY);
  ctx.closePath();
  fillAndStroke(ctx, grad, '#470b10', 2.8);

  // Draped black silk tassel
  ctx.strokeStyle = '#161414';
  ctx.lineWidth = velvet ? 6 : 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 19, topY + 2);
  ctx.quadraticCurveTo(cx - 34, topY + 18, cx - 36, 158);
  ctx.stroke();

  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 36, 154);
  ctx.lineTo(cx - 39, 170);
  ctx.moveTo(cx - 35, 154);
  ctx.lineTo(cx - 32, 170);
  ctx.stroke();
}

function drawEffendiSuitFigure(
  ctx: CanvasRenderingContext2D,
  opts: {
    suitColor: string;
    suitDark: string;
    vestColor: string;
    tieColor: string;
    pinstripe?: boolean;
    pocketSquare?: boolean;
    skinBase: string;
    skinShadow: string;
    hairColor: string;
    mustacheStyle: 'thin' | 'classic' | 'full';
    hat: 'tarboosh_classic' | 'tarboosh_velvet' | 'taqiya';
  }
): void {
  const cx = 256;

  // Tapered trousers
  const trouserGrad = ctx.createLinearGradient(cx - 50, 455, cx + 50, 725);
  trouserGrad.addColorStop(0, opts.suitColor);
  trouserGrad.addColorStop(1, opts.suitDark);

  ctx.beginPath();
  ctx.moveTo(cx - 44, 455);
  ctx.lineTo(cx - 6, 455);
  ctx.lineTo(cx - 14, 722);
  ctx.lineTo(cx - 46, 722);
  ctx.closePath();
  fillAndStroke(ctx, trouserGrad);

  ctx.beginPath();
  ctx.moveTo(cx + 6, 455);
  ctx.lineTo(cx + 44, 455);
  ctx.lineTo(cx + 46, 722);
  ctx.lineTo(cx + 14, 722);
  ctx.closePath();
  fillAndStroke(ctx, trouserGrad);

  // Polished 1947 Oxford shoes
  for (const sx of [cx - 32, cx + 32]) {
    ctx.beginPath();
    ctx.ellipse(sx, 732, 26, 13, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#1c1816', '#0e0c0b', 2.5);
  }

  // Arms & hands (resting naturally along tailored jacket)
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 56, 272);
    ctx.quadraticCurveTo(cx + dir * 74, 345, cx + dir * 68, 444);
    ctx.lineTo(cx + dir * 46, 446);
    ctx.quadraticCurveTo(cx + dir * 48, 355, cx + dir * 44, 286);
    ctx.closePath();
    fillAndStroke(ctx, opts.suitColor);

    // Hand
    ctx.beginPath();
    ctx.ellipse(cx + dir * 57, 458, 11, 15, dir * 0.12, 0, Math.PI * 2);
    fillAndStroke(ctx, opts.skinBase, '#7b563c', 2.2);
  }

  // Tailored 1947 jacket torso
  const coatGrad = ctx.createLinearGradient(cx - 62, 266, cx + 62, 476);
  coatGrad.addColorStop(0, opts.suitColor);
  coatGrad.addColorStop(1, opts.suitDark);
  ctx.beginPath();
  ctx.moveTo(cx - 58, 272);
  ctx.quadraticCurveTo(cx, 258, cx + 58, 272);
  ctx.lineTo(cx + 52, 468);
  ctx.quadraticCurveTo(cx, 480, cx - 52, 468);
  ctx.closePath();
  fillAndStroke(ctx, coatGrad);

  if (opts.pinstripe) {
    ctx.strokeStyle = 'rgba(130, 148, 178, 0.35)';
    ctx.lineWidth = 2;
    for (const px of [-38, -24, 24, 38]) {
      ctx.beginPath();
      ctx.moveTo(cx + px, 276);
      ctx.lineTo(cx + px * 0.92, 466);
      ctx.stroke();
    }
  }

  // Waistcoat V
  ctx.beginPath();
  ctx.moveTo(cx - 24, 272);
  ctx.lineTo(cx + 24, 272);
  ctx.lineTo(cx + 14, 412);
  ctx.lineTo(cx - 14, 412);
  ctx.closePath();
  fillAndStroke(ctx, opts.vestColor, INK_OUTLINE, 2);

  // Crisp ivory shirt collar
  ctx.beginPath();
  ctx.moveTo(cx - 20, 268);
  ctx.lineTo(cx + 20, 268);
  ctx.lineTo(cx, 356);
  ctx.closePath();
  fillAndStroke(ctx, '#f8f2e6', '#bfb098', 1.8);

  // Silk tie + gold tie bar
  ctx.beginPath();
  ctx.moveTo(cx - 6, 278);
  ctx.lineTo(cx + 6, 278);
  ctx.lineTo(cx + 9, 344);
  ctx.lineTo(cx, 358);
  ctx.lineTo(cx - 9, 344);
  ctx.closePath();
  fillAndStroke(ctx, opts.tieColor, '#3d0e12', 1.6);

  ctx.strokeStyle = '#e4bf68';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 8, 322);
  ctx.lineTo(cx + 8, 322);
  ctx.stroke();

  // Peaked lapels
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 20, 270);
    ctx.lineTo(cx + dir * 42, 308);
    ctx.lineTo(cx + dir * 28, 316);
    ctx.lineTo(cx + dir * 34, 330);
    ctx.lineTo(cx + dir * 8, 382);
    ctx.closePath();
    fillAndStroke(ctx, opts.suitDark, INK_OUTLINE, 2.2);
  }

  if (opts.pocketSquare) {
    ctx.beginPath();
    ctx.moveTo(cx + 24, 320);
    ctx.lineTo(cx + 42, 314);
    ctx.lineTo(cx + 40, 328);
    ctx.lineTo(cx + 24, 328);
    ctx.closePath();
    fillAndStroke(ctx, '#faf4e6', '#b7a88e', 1.5);

    ctx.strokeStyle = '#dfb555';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 386, 30, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  // Face & hair
  drawSculptedFace(ctx, {
    skinBase: opts.skinBase,
    skinShadow: opts.skinShadow,
    hairColor: opts.hairColor,
    isFemale: false,
    mustacheStyle: opts.mustacheStyle,
    lipColor: '#864b40',
  });

  // Side-part dark hair under hat
  ctx.fillStyle = opts.hairColor;
  ctx.beginPath();
  ctx.moveTo(cx - 35, 188);
  ctx.quadraticCurveTo(cx - 36, 152, cx, 148);
  ctx.quadraticCurveTo(cx + 36, 152, cx + 35, 188);
  ctx.quadraticCurveTo(cx + 28, 168, cx, 166);
  ctx.quadraticCurveTo(cx - 28, 168, cx - 35, 188);
  ctx.closePath();
  ctx.fill();

  if (opts.hat === 'taqiya') {
    ctx.beginPath();
    ctx.arc(cx, 158, 34, Math.PI, Math.PI * 2);
    fillAndStroke(ctx, '#f2ead9', '#b5a284', 2.4);
  } else {
    drawTarboosh(ctx, opts.hat === 'tarboosh_velvet');
  }
}

function drawGalabeyaFigure(
  ctx: CanvasRenderingContext2D,
  opts: {
    robeColor: string;
    vestColor: string;
    skinBase: string;
    skinShadow: string;
    mustacheStyle: 'classic' | 'full';
    headwear: 'taqiya' | 'turban';
    hasTray?: boolean;
  }
): void {
  const cx = 256;

  // Shoes
  for (const sx of [cx - 30, cx + 30]) {
    ctx.beginPath();
    ctx.ellipse(sx, 732, 24, 12, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#2a2019', '#140f0c', 2.4);
  }

  // Flowing 1947 cotton galabeya
  const robeGrad = ctx.createLinearGradient(cx - 70, 268, cx + 70, 720);
  robeGrad.addColorStop(0, opts.robeColor);
  robeGrad.addColorStop(1, '#b8a98f');
  ctx.beginPath();
  ctx.moveTo(cx - 56, 272);
  ctx.quadraticCurveTo(cx, 258, cx + 56, 272);
  ctx.lineTo(cx + 76, 718);
  ctx.quadraticCurveTo(cx, 732, cx - 76, 718);
  ctx.closePath();
  fillAndStroke(ctx, robeGrad);

  // Sleeves & hands
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 54, 274);
    ctx.lineTo(cx + dir * 74, 434);
    ctx.lineTo(cx + dir * 48, 438);
    ctx.lineTo(cx + dir * 42, 290);
    ctx.closePath();
    fillAndStroke(ctx, opts.robeColor);

    ctx.beginPath();
    ctx.ellipse(cx + dir * 60, 450, 11, 14, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, opts.skinBase, '#7b563c', 2.2);
  }

  // Tailored sediri vest
  ctx.beginPath();
  ctx.moveTo(cx - 52, 272);
  ctx.lineTo(cx - 10, 272);
  ctx.lineTo(cx - 10, 432);
  ctx.lineTo(cx - 58, 428);
  ctx.closePath();
  fillAndStroke(ctx, opts.vestColor);

  ctx.beginPath();
  ctx.moveTo(cx + 10, 272);
  ctx.lineTo(cx + 52, 272);
  ctx.lineTo(cx + 58, 428);
  ctx.lineTo(cx + 10, 432);
  ctx.closePath();
  fillAndStroke(ctx, opts.vestColor);

  // Placket embroidery
  ctx.strokeStyle = '#9a7d55';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 276);
  ctx.lineTo(cx, 380);
  ctx.stroke();

  if (opts.hasTray) {
    // Brass Cairo ahwa tray
    ctx.beginPath();
    ctx.ellipse(cx + 84, 412, 42, 14, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#cfa14b', '#6d4e1b', 2.5);
  }

  drawSculptedFace(ctx, {
    skinBase: opts.skinBase,
    skinShadow: opts.skinShadow,
    hairColor: opts.headwear === 'turban' ? '#4a433d' : '#241c18',
    isFemale: false,
    mustacheStyle: opts.mustacheStyle,
    lipColor: '#82473c',
  });

  if (opts.headwear === 'turban') {
    ctx.beginPath();
    ctx.ellipse(cx, 140, 48, 28, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#f2ead9', '#ad9c80', 2.6);
    ctx.beginPath();
    ctx.moveTo(cx - 24, 118);
    ctx.lineTo(cx + 24, 118);
    ctx.lineTo(cx + 18, 134);
    ctx.lineTo(cx - 18, 134);
    ctx.closePath();
    fillAndStroke(ctx, '#8b1e24', '#4d1014', 2);
  } else {
    ctx.beginPath();
    ctx.arc(cx, 158, 35, Math.PI, Math.PI * 2);
    fillAndStroke(ctx, '#f3ece0', '#b5a284', 2.4);
  }
}

function drawModernLadyFigure(
  ctx: CanvasRenderingContext2D,
  opts: {
    dressColor: string;
    dressDark: string;
    skinBase: string;
    skinShadow: string;
    hairColor: string;
    isMatriarch?: boolean;
  }
): void {
  const cx = 256;

  // Back wavy 1947 hair silhouette
  ctx.beginPath();
  ctx.moveTo(cx - 50, 198);
  ctx.quadraticCurveTo(cx - 56, 152, cx - 32, 136);
  ctx.quadraticCurveTo(cx, 118, cx + 32, 136);
  ctx.quadraticCurveTo(cx + 56, 152, cx + 50, 198);
  ctx.quadraticCurveTo(cx + 54, 232, cx + 38, 246);
  ctx.lineTo(cx - 38, 246);
  ctx.quadraticCurveTo(cx - 54, 232, cx - 50, 198);
  ctx.closePath();
  fillAndStroke(ctx, opts.hairColor, '#140e0b', 2.5);

  // Calves & 1947 heels
  for (const lx of [cx - 20, cx + 20]) {
    ctx.beginPath();
    ctx.moveTo(lx - 10, 646);
    ctx.lineTo(lx + 10, 646);
    ctx.lineTo(lx + 7, 722);
    ctx.lineTo(lx - 7, 722);
    ctx.closePath();
    fillAndStroke(ctx, opts.skinBase, '#855f44', 2);

    ctx.beginPath();
    ctx.ellipse(lx, 732, 20, 10, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#201815', '#0e0b0a', 2.2);
  }

  // Graceful tailored 1947 midi silk dress (cinched waist + A-line skirt)
  const dressGrad = ctx.createLinearGradient(cx - 72, 270, cx + 72, 660);
  dressGrad.addColorStop(0, opts.dressColor);
  dressGrad.addColorStop(1, opts.dressDark);
  ctx.beginPath();
  ctx.moveTo(cx - 46, 274);
  ctx.quadraticCurveTo(cx, 264, cx + 46, 274);
  ctx.quadraticCurveTo(cx + 52, 326, cx + 34, 396);
  ctx.quadraticCurveTo(cx + 68, 520, cx + 76, 654);
  ctx.quadraticCurveTo(cx, 672, cx - 76, 654);
  ctx.quadraticCurveTo(cx - 68, 520, cx - 34, 396);
  ctx.quadraticCurveTo(cx - 52, 326, cx - 46, 274);
  ctx.closePath();
  fillAndStroke(ctx, dressGrad);

  // Delicate sleeves & arms
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 44, 274);
    ctx.quadraticCurveTo(cx + dir * 64, 294, cx + dir * 58, 336);
    ctx.lineTo(cx + dir * 40, 336);
    ctx.closePath();
    fillAndStroke(ctx, opts.dressColor);

    ctx.beginPath();
    ctx.moveTo(cx + dir * 52, 336);
    ctx.lineTo(cx + dir * 56, 444);
    ctx.lineTo(cx + dir * 40, 444);
    ctx.lineTo(cx + dir * 42, 336);
    ctx.closePath();
    fillAndStroke(ctx, opts.skinBase, '#855f44', 2);
  }

  // Sweetheart neckline + ivory lace trim
  ctx.beginPath();
  ctx.moveTo(cx - 26, 270);
  ctx.quadraticCurveTo(cx, 306, cx + 26, 270);
  ctx.closePath();
  fillAndStroke(ctx, opts.skinBase, '#f5ecd8', 3.5);

  // Waist belt
  ctx.beginPath();
  ctx.rect(cx - 35, 390, 70, 14);
  fillAndStroke(ctx, opts.dressDark, INK_OUTLINE, 2);

  // Vintage pearl brooch
  ctx.beginPath();
  ctx.ellipse(cx + 26, 304, 7, 5.5, 0, 0, Math.PI * 2);
  fillAndStroke(ctx, '#d4af5e', '#735822', 1.6);
  ctx.beginPath();
  ctx.ellipse(cx + 26, 304, 3.8, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fbf6ec';
  ctx.fill();

  drawSculptedFace(ctx, {
    skinBase: opts.skinBase,
    skinShadow: opts.skinShadow,
    hairColor: opts.hairColor,
    isFemale: true,
    mustacheStyle: 'none',
    lipColor: opts.isMatriarch ? '#9c4a46' : '#b24143',
    hasPearls: !opts.isMatriarch,
  });

  // Pearl necklace
  if (!opts.isMatriarch) {
    ctx.fillStyle = '#fbf6ec';
    ctx.strokeStyle = '#c4b193';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const px = cx - 22 + t * 44;
      const py = 266 + Math.sin(t * Math.PI) * 14;
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Front hair wave
  ctx.fillStyle = opts.hairColor;
  ctx.beginPath();
  ctx.moveTo(cx - 35, 186);
  ctx.quadraticCurveTo(cx - 32, 152, cx - 4, 148);
  ctx.quadraticCurveTo(cx + 16, 156, cx + 33, 166);
  ctx.quadraticCurveTo(cx + 38, 178, cx + 35, 190);
  ctx.quadraticCurveTo(cx + 28, 166, cx + 2, 160);
  ctx.quadraticCurveTo(cx - 22, 160, cx - 35, 186);
  ctx.closePath();
  ctx.fill();
}

function drawTraditionalLadyFigure(
  ctx: CanvasRenderingContext2D,
  opts: { skinBase: string; skinShadow: string }
): void {
  const cx = 256;

  // Shoes
  for (const sx of [cx - 26, cx + 26]) {
    ctx.beginPath();
    ctx.ellipse(sx, 732, 22, 10, 0, 0, Math.PI * 2);
    fillAndStroke(ctx, '#1c1816', '#0e0c0b', 2.2);
  }

  // Traditional 1940s Cairo melaya wrap over warm embroidered dress
  ctx.beginPath();
  ctx.moveTo(cx - 56, 266);
  ctx.quadraticCurveTo(cx - 48, 134, cx, 132);
  ctx.quadraticCurveTo(cx + 48, 134, cx + 56, 266);
  ctx.lineTo(cx + 76, 718);
  ctx.quadraticCurveTo(cx, 732, cx - 76, 718);
  ctx.closePath();
  fillAndStroke(ctx, '#262326', '#141114', 2.8);

  // Warm terracotta embroidered bodice peek
  ctx.beginPath();
  ctx.moveTo(cx - 30, 272);
  ctx.lineTo(cx + 30, 272);
  ctx.lineTo(cx + 24, 438);
  ctx.lineTo(cx - 24, 438);
  ctx.closePath();
  fillAndStroke(ctx, '#954738', '#4f2219', 2);

  drawSculptedFace(ctx, {
    skinBase: opts.skinBase,
    skinShadow: opts.skinShadow,
    hairColor: '#2c2420',
    isFemale: true,
    mustacheStyle: 'none',
    lipColor: '#954b43',
  });
}

function drawPlayerCanvas(
  ctx: CanvasRenderingContext2D,
  visuals: ResolvedPlayerVisuals
): void {
  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);

  if (visuals.bodyStyle === 'baladi_galabeya') {
    drawGalabeyaFigure(ctx, {
      robeColor: '#efe6d2',
      vestColor: '#5e4633',
      skinBase: '#e3b690',
      skinShadow: '#c18d67',
      mustacheStyle: 'classic',
      headwear: visuals.hatStyle === 'taqiya_baladi' ? 'taqiya' : 'taqiya',
    });
    if (visuals.hatStyle !== 'taqiya_baladi') {
      drawTarboosh(ctx, visuals.hatStyle === 'tarboosh_velvet');
    }
  } else {
    const isTailored = visuals.bodyStyle === 'soliman_tailored';
    drawEffendiSuitFigure(ctx, {
      suitColor: isTailored ? '#1f2736' : '#b78e5f',
      suitDark: isTailored ? '#141a25' : '#997144',
      vestColor: isTailored ? '#253042' : '#c49d6e',
      tieColor: isTailored ? '#9a1d28' : '#7f1d24',
      pinstripe: isTailored,
      pocketSquare: isTailored,
      skinBase: '#e3b690',
      skinShadow: '#c18d67',
      hairColor: '#1d1512',
      mustacheStyle: visuals.headStyle === 'film_star' ? 'thin' : 'classic',
      hat:
        visuals.hatStyle === 'taqiya_baladi'
          ? 'taqiya'
          : visuals.hatStyle === 'tarboosh_velvet'
            ? 'tarboosh_velvet'
            : 'tarboosh_classic',
    });
  }

  // Accessories
  if (visuals.hasMonocle) {
    ctx.strokeStyle = '#e0b752';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(271, 192, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (visuals.hasSilverCane) {
    ctx.strokeStyle = '#181514';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(334, 456);
    ctx.lineTo(356, 734);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(342, 448, 14, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlayerCosmeticOverlayCanvas(
  ctx: CanvasRenderingContext2D,
  visuals: ResolvedPlayerVisuals
): void {
  ctx.clearRect(0, 0, 256, 384);

  if (visuals.bodyStyle === 'soliman_tailored') {
    ctx.fillStyle = '#faf5ea';
    ctx.fillRect(142, 152, 14, 9);
    ctx.strokeStyle = '#e2b95b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(128, 198, 20, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  if (visuals.hatStyle === 'tarboosh_velvet') {
    ctx.fillStyle = 'rgba(138, 16, 28, 0.42)';
    ctx.beginPath();
    ctx.moveTo(104, 62);
    ctx.lineTo(152, 62);
    ctx.lineTo(146, 26);
    ctx.lineTo(110, 26);
    ctx.closePath();
    ctx.fill();
  }

  if (visuals.hasMonocle) {
    ctx.strokeStyle = '#e5be5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(137, 86, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(229, 190, 92, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(144, 90);
    ctx.quadraticCurveTo(152, 114, 144, 144);
    ctx.stroke();
  }

  if (visuals.hasSilverCane) {
    ctx.strokeStyle = '#191615';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(182, 204);
    ctx.lineTo(202, 360);
    ctx.stroke();

    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(188, 200, 10, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
}

export type CharacterSpriteVariant =
  | 'player'
  | 'bawab'
  | 'amina'
  | 'nadia'
  | 'abdo'
  | 'umm_ibrahim';

export interface Character2DRig {
  root: TransformNode;
  billboard: Mesh;
  shadow: Mesh;
}

interface ModularAssetManifest {
  id: string;
  baseUrl: string;
  body: {
    albedo: string;
    normal?: string;
    orm?: string;
    layout: ModularSpritesheetLayout;
  };
  head: {
    albedo: string;
    normal?: string;
    orm?: string;
    baseNeckPosition?: { x: number; y: number };
    size?: { width: number; height: number };
  };
  accessory?: {
    albedo: string;
    normal?: string;
    orm?: string;
    offsetFromHead: { x: number; y: number };
    size: { width: number; height: number };
    spring?: SpringBoneConfig;
  };
}

function attachPbrCutoutFallback(
  scene: Scene,
  name: string,
  root: TransformNode,
  fallbackPlane: Mesh,
  baseUrl: string
): Mesh {
  const albedo = new Texture(`${baseUrl}_albedo.png`, scene);
  const normal = new Texture(`${baseUrl}_normal.png`, scene);
  const orm = new Texture(`${baseUrl}_orm.png`, scene);

  const pbrMat = createPaintedShellPBRMaterial(scene, {
    name: `${name}_cutout_pbr`,
    albedoTexture: albedo,
    normalTexture: normal,
    ormTexture: orm,
    alphaCutout: true,
    alphaCutOff: 0.35,
    roughness: 0.9,
    metallic: 0.0,
  });
  pbrMat.emissiveColor = Color3.Black();
  pbrMat.useAmbientOcclusionFromMetallicTextureRed = false;
  pbrMat.useMetallnessFromMetallicTextureBlue = false;
  pbrMat.usePhysicalLightFalloff = false;
  pbrMat.directIntensity = 1.35;
  pbrMat.specularIntensity = 0.12;
  pbrMat.twoSidedLighting = true;
  if (pbrMat.bumpTexture) {
    pbrMat.bumpTexture.level = 0.5;
  }

  const pbrPlane = MeshBuilder.CreatePlane(
    `${name}_pbr_card`,
    { width: 0.852, height: 1.72 },
    scene
  );
  pbrPlane.position.y = fallbackPlane.position.y;
  pbrPlane.parent = root;
  pbrPlane.material = pbrMat;
  pbrPlane.isVisible = false;

  let pbrLoaded = false;

  const syncPbrWithVisuals = (visuals: ResolvedPlayerVisuals) => {
    if (scene.isDisposed || !pbrLoaded) return;
    const useDynamicSilhouette = visuals.bodyStyle === 'baladi_galabeya';
    pbrPlane.isVisible = !useDynamicSilhouette;
    fallbackPlane.isVisible = useDynamicSilhouette;
    pbrMat.albedoColor =
      visuals.bodyStyle === 'soliman_tailored'
        ? new Color3(0.76, 0.8, 0.88)
        : Color3.White();
  };

  albedo.onLoadObservable.addOnce(() => {
    pbrLoaded = true;
    syncPbrWithVisuals(currentPlayerVisuals);
  });

  playerVisualListeners.add(syncPbrWithVisuals);

  const observer = scene.onBeforeRenderObservable.add(() => {
    if (scene.isDisposed || !pbrPlane.isVisible) return;
    pbrPlane.position.y = fallbackPlane.position.y;
    pbrPlane.scaling.x = fallbackPlane.scaling.x < 0 ? -1 : 1;
  });

  scene.onDisposeObservable.add(() => {
    playerVisualListeners.delete(syncPbrWithVisuals);
  });

  scene.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(observer);
    pbrPlane.dispose(false, true);
  });

  return pbrPlane;
}

function attachModularUpgradeIfAvailable(
  scene: Scene,
  name: string,
  root: TransformNode,
  fallbackPlane: Mesh,
  manifestUrl: string,
  pbrCutoutBaseUrl?: string
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;

  let disposed = false;
  let modularRig: ModularCharacterRig | null = null;
  let pbrCard: Mesh | null = null;

  scene.onDisposeObservable.add(() => {
    disposed = true;
    modularRig?.dispose();
    modularRig = null;
    pbrCard = null;
  });

  void fetch(manifestUrl)
    .then(async (res) => {
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) return null;
      return (await res.json()) as ModularAssetManifest;
    })
    .then((manifest) => {
      if (disposed || scene.isDisposed) return;

      if (!manifest) {
        if (pbrCutoutBaseUrl) {
          pbrCard = attachPbrCutoutFallback(
            scene,
            name,
            root,
            fallbackPlane,
            pbrCutoutBaseUrl
          );
        }
        return;
      }

      const base = manifest.baseUrl.replace(/\/$/, '');
      const loadTex = (file?: string) =>
        file ? new Texture(`${base}/${file}`, scene) : undefined;

      const bodyAlbedo = loadTex(manifest.body.albedo);
      const headAlbedo = loadTex(manifest.head.albedo);
      if (!bodyAlbedo || !headAlbedo) return;

      modularRig = createModularCharacterRig(scene, {
        name: `${name}_modular`,
        body: {
          albedo: bodyAlbedo,
          normal: loadTex(manifest.body.normal),
          orm: loadTex(manifest.body.orm),
        },
        layout: manifest.body.layout,
        head: {
          albedo: headAlbedo,
          normal: loadTex(manifest.head.normal),
          orm: loadTex(manifest.head.orm),
        },
        headSize: manifest.head.size,
        baseNeckPosition: manifest.head.baseNeckPosition,
        accessory: manifest.accessory
          ? {
              maps: {
                albedo: new Texture(`${base}/${manifest.accessory.albedo}`, scene),
                normal: loadTex(manifest.accessory.normal),
                orm: loadTex(manifest.accessory.orm),
              },
              width: manifest.accessory.size.width,
              height: manifest.accessory.size.height,
              offsetFromHead: manifest.accessory.offsetFromHead,
              spring: manifest.accessory.spring,
            }
          : undefined,
      });

      modularRig.root.parent = root;
      modularRig.shadow.isVisible = false;
      fallbackPlane.isVisible = false;
      if (pbrCard) pbrCard.isVisible = false;

      let prevX = root.position.x;
      let prevZ = root.position.z;
      let elapsed = 0;

      scene.onBeforeRenderObservable.add(() => {
        if (!modularRig || disposed) return;
        const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05);
        elapsed += dt;
        const dx = root.position.x - prevX;
        const dz = root.position.z - prevZ;
        prevX = root.position.x;
        prevZ = root.position.z;

        const moving = Math.hypot(dx, dz) > 0.0008;
        const facing: -1 | 1 = fallbackPlane.scaling.x < 0 ? -1 : 1;
        modularRig.setFacing(facing);

        const breezeX = Math.sin(elapsed * 1.9) * 0.45;
        modularRig.update(dt, moving ? 'walk' : 'idle', breezeX);
      });
    })
    .catch(() => {
      if (!disposed && !scene.isDisposed && pbrCutoutBaseUrl) {
        pbrCard = attachPbrCutoutFallback(
          scene,
          name,
          root,
          fallbackPlane,
          pbrCutoutBaseUrl
        );
      }
    });
}

function drawCharacterTexture(
  scene: Scene,
  name: string,
  variant: CharacterSpriteVariant,
  tints?: ActorRigTints
): DynamicTexture {
  const tex = new DynamicTexture(
    name,
    { width: SPRITE_W, height: SPRITE_H },
    scene,
    true
  );
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);

  if (variant === 'player') {
    drawPlayerCanvas(ctx, currentPlayerVisuals);
  } else if (variant === 'bawab') {
    drawGalabeyaFigure(ctx, {
      robeColor: tints?.secondaryHex ?? '#d4c5ab',
      vestColor: tints?.primaryHex ?? '#3f352e',
      skinBase: tints?.skinToneHex ?? '#d4a179',
      skinShadow: '#b07c55',
      mustacheStyle: 'full',
      headwear: 'turban',
    });
  } else if (variant === 'abdo') {
    drawGalabeyaFigure(ctx, {
      robeColor: tints?.primaryHex ?? '#6b5845',
      vestColor: '#4a3a2c',
      skinBase: tints?.skinToneHex ?? '#d19b72',
      skinShadow: '#ae7952',
      mustacheStyle: 'full',
      headwear: 'taqiya',
      hasTray: true,
    });
  } else if (variant === 'umm_ibrahim') {
    drawTraditionalLadyFigure(ctx, {
      skinBase: tints?.skinToneHex ?? '#dfb38d',
      skinShadow: '#bd8d68',
    });
  } else if (variant === 'amina') {
    drawModernLadyFigure(ctx, {
      dressColor: tints?.primaryHex ?? '#782d36',
      dressDark: '#4f1b22',
      skinBase: tints?.skinToneHex ?? '#e5be9c',
      skinShadow: '#c59876',
      hairColor: '#5c534c',
      isMatriarch: true,
    });
  } else {
    drawModernLadyFigure(ctx, {
      dressColor: tints?.primaryHex ?? '#1e6966',
      dressDark: '#124644',
      skinBase: tints?.skinToneHex ?? '#edc6a6',
      skinShadow: '#cc9d7b',
      hairColor: '#211712',
    });
  }

  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/**
 * Creates a grounded 2D character standing in the 3D world with a soft contact shadow,
 * 6-head Golden-Age 1947 Cairo Cinema proportions, and optional data-driven `ActorRigTints`.
 */
export function createGrounded2DCharacter(
  scene: Scene,
  name: string,
  variant: CharacterSpriteVariant,
  tints?: ActorRigTints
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
  const tex = drawCharacterTexture(scene, `${name}_tex`, variant, tints);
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

  if (variant === 'player') {
    const overlayPlane = MeshBuilder.CreatePlane(
      `${name}_cosmetic_overlay`,
      { width: 1.15, height: 1.72 },
      scene
    );
    overlayPlane.position.y = plane.position.y;
    overlayPlane.position.z = -0.015;
    overlayPlane.parent = root;

    const overlayTex = new DynamicTexture(
      `${name}_cosmetic_tex`,
      { width: 256, height: 384 },
      scene,
      true
    );
    const overlayMat = new StandardMaterial(`${name}_cosmetic_mat`, scene);
    overlayMat.diffuseTexture = overlayTex;
    overlayMat.useAlphaFromDiffuseTexture = true;
    overlayMat.specularColor = new Color3(0.08, 0.08, 0.08);
    overlayMat.emissiveColor = new Color3(0.14, 0.13, 0.12);
    overlayMat.backFaceCulling = false;
    overlayPlane.material = overlayMat;

    const applyVisualsToPlayer = (visuals: ResolvedPlayerVisuals) => {
      if (scene.isDisposed) return;
      const baseCtx = tex.getContext() as unknown as CanvasRenderingContext2D;
      drawPlayerCanvas(baseCtx, visuals);
      tex.hasAlpha = true;
      tex.update();

      const ovCtx = overlayTex.getContext() as unknown as CanvasRenderingContext2D;
      drawPlayerCosmeticOverlayCanvas(ovCtx, visuals);
      overlayTex.hasAlpha = true;
      overlayTex.update();
      overlayPlane.isVisible = visuals.bodyStyle !== 'baladi_galabeya';
    };

    applyVisualsToPlayer(currentPlayerVisuals);
    playerVisualListeners.add(applyVisualsToPlayer);

    const overlayObserver = scene.onBeforeRenderObservable.add(() => {
      if (scene.isDisposed) return;
      overlayPlane.position.y = plane.position.y;
      overlayPlane.scaling.x = plane.scaling.x < 0 ? -1 : 1;
    });

    scene.onDisposeObservable.add(() => {
      playerVisualListeners.delete(applyVisualsToPlayer);
      scene.onBeforeRenderObservable.remove(overlayObserver);
      overlayPlane.dispose(false, true);
    });

    attachModularUpgradeIfAvailable(
      scene,
      name,
      root,
      plane,
      '/assets/characters/protagonist/manifest.json',
      '/assets/characters/protagonist/protagonist'
    );
  }

  return { root, billboard: plane, shadow };
}
