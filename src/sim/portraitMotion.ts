import type { CrushStage, SocialTier } from './social';
import type { BilingualText, ExpressionId } from './types';

/**
 * Portrait & Motion Framework API (Future-Proof Extensible Protocol)
 *
 * Cleanly decouples semantic emotional/body-language performance ("WHAT the
 * character feels and subtly shows") from visual rendering ("HOW it is drawn").
 *
 * Today: Rendered by the built-in `default_vector_2d` adapter (breathing, blinking,
 * dynamic blush opacity, gaze shift, posture tilt, and subtle non-spoiler micro-cues).
 * Tomorrow: Plug in high-craft layered spritesheets, Spine, Live2D, or WebGL rigs
 * via `registerPortraitRendererAdapter(...)` without touching simulation or dialogue code.
 */

export type PortraitGaze =
  | 'direct'
  | 'averted_shy'
  | 'side_glance'
  | 'downward'
  | 'warm_hold';

export type PortraitPosture =
  | 'relaxed'
  | 'formal'
  | 'leaning_in'
  | 'guarded'
  | 'shy_shift';

export type PortraitGestureCue =
  | 'none'
  | 'soft_nod'
  | 'adjust_collar'
  | 'avert_eyes'
  | 'warm_smile_linger'
  | 'thoughtful_pause'
  | 'brisk_wave';

export interface PortraitMotionDirective {
  expression: ExpressionId;
  gaze: PortraitGaze;
  posture: PortraitPosture;
  /** 0..1 continuous cheek blush intensity (subtle, never labeled as a stat) */
  blushIntensity: number;
  /** Breathing cycle rate multiplier (1.0 = calm, >1.15 = slightly flustered/nervous) */
  breathRate: number;
  /** Average blink interval in milliseconds */
  blinkIntervalMs: number;
  gesture: PortraitGestureCue;
  /** Optional literary 1947 stage-direction / body-language observation (never exposes numbers or "Crush" labels) */
  bodyLanguageCue?: BilingualText;
}

export interface PortraitRigMetadata {
  rigId: string;
  adapterId: string;
  assetManifestUrl?: string;
  supportedGestures?: PortraitGestureCue[];
}

export interface PortraitRenderPayload {
  speakerId: string;
  directive: PortraitMotionDirective;
  rigMetadata?: PortraitRigMetadata;
}

export interface PortraitRendererAdapter {
  readonly id: string;
  readonly label: string;
  readonly supports: {
    gaze: boolean;
    blush: boolean;
    posture: boolean;
    gestures: boolean;
  };
  /** Returns normalized CSS custom properties / transform tokens any renderer can consume */
  computeMotionStyleVars: (directive: PortraitMotionDirective) => Record<string, string>;
}

const rendererAdapters = new Map<string, PortraitRendererAdapter>();
const actorRigBindings = new Map<string, PortraitRigMetadata>();

export const DEFAULT_VECTOR_2D_ADAPTER: PortraitRendererAdapter = {
  id: 'default_vector_2d',
  label: '1947 Cairo Layered SVG Portrait Adapter',
  supports: {
    gaze: true,
    blush: true,
    posture: true,
    gestures: true,
  },
  computeMotionStyleVars(directive: PortraitMotionDirective) {
    const gazeOffsetX =
      directive.gaze === 'averted_shy'
        ? '1.6px'
        : directive.gaze === 'side_glance'
          ? '-1.5px'
          : '0px';
    const gazeOffsetY =
      directive.gaze === 'downward' || directive.gaze === 'averted_shy'
        ? '1.1px'
        : '0px';
    const postureTiltDeg =
      directive.posture === 'shy_shift'
        ? '-1.6deg'
        : directive.posture === 'leaning_in'
          ? '1.2deg'
          : directive.posture === 'guarded'
            ? '-0.8deg'
            : '0deg';
    const postureScale = directive.posture === 'leaning_in' ? '1.025' : '1';
    const breathDurationSec = Math.max(2.2, 4.4 / Math.max(0.6, directive.breathRate));

    return {
      '--portrait-gaze-x': gazeOffsetX,
      '--portrait-gaze-y': gazeOffsetY,
      '--portrait-blush': String(Math.max(0, Math.min(1, directive.blushIntensity)).toFixed(2)),
      '--portrait-tilt': postureTiltDeg,
      '--portrait-scale': postureScale,
      '--portrait-breath-duration': `${breathDurationSec.toFixed(2)}s`,
    };
  },
};

rendererAdapters.set(DEFAULT_VECTOR_2D_ADAPTER.id, DEFAULT_VECTOR_2D_ADAPTER);

export function registerPortraitRendererAdapter(
  adapter: PortraitRendererAdapter
): void {
  rendererAdapters.set(adapter.id, adapter);
}

export function getPortraitRendererAdapter(
  adapterId?: string
): PortraitRendererAdapter {
  if (adapterId && rendererAdapters.has(adapterId)) {
    return rendererAdapters.get(adapterId)!;
  }
  return DEFAULT_VECTOR_2D_ADAPTER;
}

export function listPortraitRendererAdapters(): PortraitRendererAdapter[] {
  return [...rendererAdapters.values()];
}

export function bindPortraitRig(
  speakerId: string,
  metadata: PortraitRigMetadata
): void {
  actorRigBindings.set(speakerId, metadata);
}

export function getPortraitRigBinding(
  speakerId: string
): PortraitRigMetadata | undefined {
  return actorRigBindings.get(speakerId);
}

export interface DeriveMotionInput {
  expression: ExpressionId;
  socialTier?: SocialTier;
  /** Strictly internal — translated to subtle gaze/blush/posture, never shown as text label */
  hiddenCrushStage?: CrushStage;
  impressionScore?: number;
  isBusy?: boolean;
  seed?: number;
}

const SHY_BODY_CUES: readonly BilingualText[] = [
  {
    ar: 'يُطيل النظر لحظة ثم يشيح بعينيه بابتسامة خفيفة خجولة.',
    en: 'Holds your gaze a beat too long, then glances aside with a quiet smile.',
  },
  {
    ar: 'يتوقف لحظة وهو يرتّب كلماته، وتظهر على ملامحه حُمرة خفيفة.',
    en: 'Pauses to steady their words, a faint warmth rising in their cheeks.',
  },
  {
    ar: 'يبتسم بخجل هادئ ويُخفض صوته قليلاً كأن الحديث يعنيه أكثر مما يبدو.',
    en: 'Offers a shy, unhurried smile, lowering their voice slightly as they speak.',
  },
];

const WARM_IMPRESSED_CUES: readonly BilingualText[] = [
  {
    ar: 'ينصت باهتمام صادق ويميل برأسه قليلاً احتراماً لحديثك.',
    en: 'Listens with genuine attentiveness, inclining their head slightly.',
  },
  {
    ar: 'تنبسط أسارير وجهه بارتياح واضح وهو يرحّب بك.',
    en: 'Their expression softens with quiet ease as they greet you.',
  },
];

const GUARDED_CUES: readonly BilingualText[] = [
  {
    ar: 'يحافظ على مسافة مهذّبة ونبرة رسمية هادئة.',
    en: 'Keeps a polite distance with a composed, formal bearing.',
  },
];

/**
 * Pure simulation -> presentation bridge translating internal feelings & impressions
 * into non-spoiler body language and PortraitMotionDirective signals.
 */
export function derivePortraitMotionDirective(
  input: DeriveMotionInput
): PortraitMotionDirective {
  const crush = input.hiddenCrushStage ?? 'none';
  const tier = input.socialTier ?? 'stranger';
  const impression = input.impressionScore ?? 0;
  const seed = Math.abs(Math.floor(input.seed ?? 0));

  if (crush === 'smitten' || crush === 'mutual_spark') {
    return {
      expression: input.expression,
      gaze: crush === 'mutual_spark' ? 'warm_hold' : 'averted_shy',
      posture: 'shy_shift',
      blushIntensity: crush === 'mutual_spark' ? 0.62 : 0.52,
      breathRate: 1.22,
      blinkIntervalMs: 3100,
      gesture: crush === 'mutual_spark' ? 'warm_smile_linger' : 'avert_eyes',
      bodyLanguageCue: SHY_BODY_CUES[seed % SHY_BODY_CUES.length],
    };
  }

  if (crush === 'fond' || crush === 'noticed') {
    return {
      expression: input.expression,
      gaze: crush === 'fond' ? 'averted_shy' : 'side_glance',
      posture: crush === 'fond' ? 'shy_shift' : 'leaning_in',
      blushIntensity: crush === 'fond' ? 0.36 : 0.2,
      breathRate: 1.12,
      blinkIntervalMs: 3600,
      gesture: crush === 'fond' ? 'avert_eyes' : 'adjust_collar',
      bodyLanguageCue:
        crush === 'fond'
          ? SHY_BODY_CUES[seed % SHY_BODY_CUES.length]
          : undefined,
    };
  }

  if (input.isBusy) {
    return {
      expression: input.expression,
      gaze: 'side_glance',
      posture: 'formal',
      blushIntensity: 0.08,
      breathRate: 1.08,
      blinkIntervalMs: 4200,
      gesture: 'thoughtful_pause',
    };
  }

  if (impression >= 24 || tier === 'confidant' || tier === 'neighbor_or_colleague') {
    return {
      expression: input.expression,
      gaze: 'warm_hold',
      posture: 'leaning_in',
      blushIntensity: 0.14,
      breathRate: 1.0,
      blinkIntervalMs: 4300,
      gesture: 'soft_nod',
      bodyLanguageCue:
        impression >= 30
          ? WARM_IMPRESSED_CUES[seed % WARM_IMPRESSED_CUES.length]
          : undefined,
    };
  }

  if (tier === 'stranger' && impression < 8) {
    return {
      expression: input.expression,
      gaze: 'direct',
      posture: 'guarded',
      blushIntensity: 0.06,
      breathRate: 0.96,
      blinkIntervalMs: 4800,
      gesture: 'none',
      bodyLanguageCue:
        impression < 0 ? GUARDED_CUES[0] : undefined,
    };
  }

  return {
    expression: input.expression,
    gaze: 'direct',
    posture: 'relaxed',
    blushIntensity: 0.1,
    breathRate: 1.0,
    blinkIntervalMs: 4400,
    gesture: 'soft_nod',
  };
}
