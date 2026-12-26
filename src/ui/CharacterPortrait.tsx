import type { CSSProperties } from 'react';
import { buildActorRigFromNpc } from '../sim/actorRig';
import { getNamedActor, type ActorEntity } from '../sim/cast';
import {
  derivePortraitMotionDirective,
  getPortraitRendererAdapter,
  getPortraitRigBinding,
  type PortraitMotionDirective,
} from '../sim/portraitMotion';
import type { ExpressionId } from '../sim/types';

interface CharacterPortraitProps {
  speakerId: string;
  expression: ExpressionId;
  archetype?: ActorEntity['appearance']['archetype'];
  motionDirective?: PortraitMotionDirective;
}

/**
 * Phase 9 (T-36) + Portrait & Motion Framework API — Golden-Age 1947 Cairo Cinema
 * Beautified Portraits. Driven by `PortraitRendererAdapter` CSS motion tokens so
 * future layered spritesheets / Spine / Live2D rigs plug in cleanly without changing UI.
 */
export function CharacterPortrait({
  speakerId,
  expression,
  archetype,
  motionDirective,
}: CharacterPortraitProps) {
  const uid = speakerId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const resolvedActor = getNamedActor(speakerId);
  const rig = resolvedActor ? buildActorRigFromNpc(resolvedActor) : null;
  const effectiveDirective =
    motionDirective ?? derivePortraitMotionDirective({ expression });
  const rigBinding = getPortraitRigBinding(speakerId);
  const adapter = getPortraitRendererAdapter(rigBinding?.adapterId);
  const motionVars = adapter.computeMotionStyleVars(effectiveDirective);
  const effectiveArchetype =
    archetype ?? resolvedActor?.appearance.archetype ?? 'effendi';

  const isLadyModern =
    speakerId === 'layla_mansour' || effectiveArchetype === 'lady_modern';
  const isMatriarch = speakerId === 'hanem_safiya';
  const isLadyTraditional =
    speakerId === 'sitt_neamat' || effectiveArchetype === 'lady_traditional';
  const isFemale = isLadyModern || isMatriarch || isLadyTraditional;
  const isBaladi = effectiveArchetype === 'baladi';
  const isWorker = effectiveArchetype === 'worker';
  const isKamal = speakerId === 'ostaz_kamal';

  const primaryColor =
    speakerId === 'layla_mansour'
      ? '#1d6a67'
      : speakerId === 'farid_shawky'
        ? '#b88f5e'
        : isMatriarch
          ? '#772b34'
          : isKamal
            ? '#524031'
            : isLadyTraditional
              ? '#2b313d'
              : rig?.tints.primaryHex ??
                (isLadyModern
                  ? '#1f6c68'
                  : isBaladi
                    ? '#5e4836'
                    : '#a9855a');

  const accentColor =
    speakerId === 'farid_shawky'
      ? '#7f1d24'
      : isLadyModern
        ? '#e8c987'
        : rig?.tints.accentHex ?? '#8a2228';

  const skinBase =
    isLadyModern || isMatriarch
      ? '#edc6a6'
      : isLadyTraditional
        ? '#e2b693'
        : isKamal
          ? '#d6a47e'
          : rig?.tints.skinToneHex ?? '#dfb28c';

  const skinShadow =
    isLadyModern || isMatriarch ? '#cfa07d' : '#be8c66';

  const hairFill = isMatriarch
    ? '#5c534c'
    : isLadyModern
      ? '#211712'
      : '#1f1814';

  const hairHighlight = isMatriarch ? '#8e847b' : '#4a3529';

  const hasTarboosh =
    !isFemale &&
    !isBaladi &&
    (speakerId === 'farid_shawky' ||
      isKamal ||
      rig?.slots.hatId?.includes('tarboosh') ||
      effectiveArchetype === 'effendi');

  const browLift =
    expression === 'curious'
      ? -2.2
      : expression === 'encouraging'
        ? -1.2
        : expression === 'knowing'
          ? -0.6
          : 0;

  const rightBrowLift = expression === 'knowing' ? -2.0 : browLift;

  const lipColor = isLadyModern
    ? '#b24143'
    : isMatriarch
      ? '#9b4a46'
      : isLadyTraditional
        ? '#954b43'
        : '#8b4e43';

  const mouthCurve =
    expression === 'curious'
      ? 'M 53 78.5 Q 60 77.2 67 78.5'
      : expression === 'knowing'
        ? 'M 51.5 78 Q 61 81.8 70 76.2'
        : expression === 'encouraging'
          ? 'M 50.5 77.2 Q 60 83.2 69.5 77.2'
          : 'M 51 77.6 Q 60 82.4 69 77.6';

  return (
    <div
      className="portrait-motion-stage"
      style={motionVars as CSSProperties}
      data-portrait-adapter={adapter.id}
      data-portrait-gaze={effectiveDirective.gaze}
      data-portrait-posture={effectiveDirective.posture}
    >
      <svg
        viewBox="0 0 120 140"
        className="portrait-svg"
        role="img"
        aria-label={resolvedActor?.identity.knownFullLabel.en ?? speakerId}
      >
      <defs>
        <radialGradient id={`bg_${uid}`} cx="50%" cy="38%" r="72%">
          <stop offset="0%" stopColor="#f6efe1" />
          <stop offset="72%" stopColor="#eadcc4" />
          <stop offset="100%" stopColor="#d7c3a1" />
        </radialGradient>
        <linearGradient id={`skin_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={skinBase} />
          <stop offset="75%" stopColor={skinBase} />
          <stop offset="100%" stopColor={skinShadow} />
        </linearGradient>
        <linearGradient id={`cloth_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor="#1b1817" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={`tarb_${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#72161c" />
          <stop offset="46%" stopColor="#9f242c" />
          <stop offset="100%" stopColor="#611218" />
        </linearGradient>
        <radialGradient id={`blush_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#d47267" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#d47267" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm Golden-Age 1947 Studio Parchment Backdrop */}
      <rect width="120" height="140" fill={`url(#bg_${uid})`} rx="6" />
      <rect
        x="3"
        y="3"
        width="114"
        height="134"
        rx="4.5"
        fill="none"
        stroke="#b89863"
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />

      {/* Back Hair / Shawl Silhouette for Female Characters */}
      {isLadyModern && (
        <g data-layer="hair-back-wavy">
          <path
            d="M 27 65 Q 24 44 38 34 Q 60 22 82 34 Q 96 45 92 66 Q 94 82 85 90 Q 79 95 73 91 L 47 91 Q 40 95 34 89 Q 26 81 27 65 Z"
            fill={hairFill}
            stroke="#140d0a"
            strokeWidth="1.1"
          />
          {/* Sculpted 1940s Marcel wave highlights */}
          <path
            d="M 33 52 Q 39 42 52 38"
            fill="none"
            stroke={hairHighlight}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M 86 54 Q 82 43 68 38"
            fill="none"
            stroke={hairHighlight}
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.6"
          />
          <path
            d="M 31 74 Q 35 79 40 77"
            fill="none"
            stroke={hairHighlight}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M 88 74 Q 84 79 79 77"
            fill="none"
            stroke={hairHighlight}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
        </g>
      )}

      {isMatriarch && (
        <g data-layer="hair-back-matriarch">
          <path
            d="M 31 62 Q 30 34 60 28 Q 90 34 89 62 Q 87 82 78 88 L 42 88 Q 33 82 31 62 Z"
            fill={hairFill}
            stroke="#2a2420"
            strokeWidth="1"
          />
          <path
            d="M 42 36 Q 60 30 78 36"
            fill="none"
            stroke={hairHighlight}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.8"
          />
        </g>
      )}

      {isLadyTraditional && (
        <g data-layer="melaya-back">
          <path
            d="M 24 140 L 28 60 Q 32 28 60 25 Q 88 28 92 60 L 96 140 Z"
            fill="#232022"
            stroke="#141113"
            strokeWidth="1.2"
          />
          <path
            d="M 32 58 Q 60 32 88 58"
            fill="none"
            stroke="#463f43"
            strokeWidth="1.5"
            opacity="0.6"
          />
        </g>
      )}

      {/* Shoulders, Torso & 1947 Tailored Attire */}
      {isFemale ? (
        <g data-layer="torso-female">
          {/* Dress base */}
          <path
            d="M 18 140 Q 22 108 44 102 L 76 102 Q 98 108 102 140 Z"
            fill={primaryColor}
            stroke="#1e1714"
            strokeWidth="1.2"
          />
          <path
            d="M 18 140 Q 22 108 44 102 L 76 102 Q 98 108 102 140 Z"
            fill={`url(#cloth_${uid})`}
            opacity="0.28"
          />
          {/* Sweetheart / draped silk neckline */}
          <path
            d="M 41 103 Q 50 117 60 120 Q 70 117 79 103 L 72 99 L 48 99 Z"
            fill={`url(#skin_${uid})`}
          />
          {/* Ivory lace trim along neckline */}
          <path
            d="M 41 105 Q 51 118 60 121 Q 69 118 79 105"
            fill="none"
            stroke="#f5ecd8"
            strokeWidth="2.4"
            strokeDasharray="2.5 1.2"
            opacity="0.9"
          />
          {/* Draped silk fold lines */}
          <path
            d="M 38 112 Q 52 126 78 134"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1"
            opacity="0.2"
          />
          <path
            d="M 82 112 Q 68 124 44 134"
            fill="none"
            stroke="#121010"
            strokeWidth="1.1"
            opacity="0.22"
          />
          {/* Vintage Gold & Pearl Brooch */}
          <ellipse
            cx="77"
            cy="122"
            rx="4.2"
            ry="3.4"
            fill="#d4af5e"
            stroke="#735822"
            strokeWidth="0.9"
          />
          <ellipse cx="77" cy="122" rx="2.3" ry="1.8" fill="#fbf6ec" />
        </g>
      ) : (
        <g data-layer="torso-male">
          {/* Tailored 1947 Suit / Galabeya Shoulders */}
          <path
            d="M 14 140 Q 18 105 44 98 L 76 98 Q 102 105 106 140 Z"
            fill={primaryColor}
            stroke="#241c17"
            strokeWidth="1.3"
          />
          <path
            d="M 14 140 Q 18 105 44 98 L 76 98 Q 102 105 106 140 Z"
            fill={`url(#cloth_${uid})`}
            opacity="0.24"
          />
          {!isBaladi && !isWorker ? (
            <>
              {/* Waistcoat V */}
              <polygon
                points="46,102 74,102 68,140 52,140"
                fill={primaryColor}
                stroke="#231b16"
                strokeWidth="0.9"
                opacity="0.92"
              />
              {/* Crisp ivory shirt collar */}
              <polygon
                points="49,97 71,97 60,127"
                fill="#f8f2e6"
                stroke="#c9bca6"
                strokeWidth="0.7"
              />
              {/* Silk tie + gold tie bar */}
              <polygon
                points="57.2,102 62.8,102 64.5,127 60,133 55.5,127"
                fill={accentColor}
                stroke="#3d0f13"
                strokeWidth="0.7"
              />
              <line
                x1="56.5"
                y1="118"
                x2="63.5"
                y2="118"
                stroke="#e2be67"
                strokeWidth="1.4"
              />
              {/* Tailored peaked suit lapels */}
              <path
                d="M 48 98 L 35 113 L 43 116 L 39 122 L 54 134 L 50 100 Z"
                fill={primaryColor}
                stroke="#231b16"
                strokeWidth="1.1"
              />
              <path
                d="M 72 98 L 85 113 L 77 116 L 81 122 L 66 134 L 70 100 Z"
                fill={primaryColor}
                stroke="#231b16"
                strokeWidth="1.1"
              />
            </>
          ) : (
            <>
              {/* Crisp cream shirt / galabeya placket */}
              <polygon points="49,99 71,99 60,128" fill="#f2ead9" />
              <line
                x1="60"
                y1="100"
                x2="60"
                y2="132"
                stroke="#8e7351"
                strokeWidth="1.8"
              />
            </>
          )}
        </g>
      )}

      {/* Tapered Neck & Under-Chin Shadow */}
      <path
        d={
          isFemale
            ? 'M 52 84 L 52 103 Q 60 108 68 103 L 68 84 Z'
            : 'M 50 83 L 50 102 Q 60 108 70 102 L 70 83 Z'
        }
        fill={`url(#skin_${uid})`}
      />
      <path
        d="M 52 86 Q 60 95 68 86 L 68 92 Q 60 98 52 92 Z"
        fill={skinShadow}
        opacity="0.55"
      />

      {/* Pearl Necklace for Modern Ladies */}
      {isLadyModern && (
        <g data-layer="pearl-necklace">
          {[46, 50, 54.5, 59.5, 64.5, 69.5, 74].map((px, idx) => {
            const py = 104 + Math.sin((idx / 6) * Math.PI) * 7.2;
            return (
              <circle
                key={px}
                cx={px}
                cy={py}
                r="2.2"
                fill="#fbf6ec"
                stroke="#c7b59a"
                strokeWidth="0.6"
              />
            );
          })}
        </g>
      )}

      {/* Ears (+ Pearl Drop Earrings for Modern Ladies) */}
      <ellipse
        cx="38.5"
        cy="66"
        rx="3.2"
        ry="5.5"
        fill={skinBase}
        stroke="#9b7252"
        strokeWidth="0.8"
      />
      <ellipse
        cx="81.5"
        cy="66"
        rx="3.2"
        ry="5.5"
        fill={skinBase}
        stroke="#9b7252"
        strokeWidth="0.8"
      />
      {isLadyModern && (
        <g data-layer="pearl-earrings">
          <ellipse cx="38" cy="73.5" rx="2.1" ry="2.8" fill="#fbf6ec" stroke="#c7b59a" strokeWidth="0.5" />
          <ellipse cx="82" cy="73.5" rx="2.1" ry="2.8" fill="#fbf6ec" stroke="#c7b59a" strokeWidth="0.5" />
        </g>
      )}

      {/* Sculpted Face Contour */}
      <path
        d={
          isFemale
            ? 'M 40 57 Q 40 39 60 39 Q 80 39 80 57 Q 79 75 68 85 Q 60 90.5 52 85 Q 41 75 40 57 Z'
            : 'M 39 56 Q 39 38 60 38 Q 81 38 81 56 Q 80 76 70 86 Q 60 91.5 50 86 Q 40 76 39 56 Z'
        }
        fill={`url(#skin_${uid})`}
        stroke="#8d6548"
        strokeWidth="0.95"
      />

      {/* Soft Warm Cheek Blush (modulated by PortraitMotionDirective) */}
      <g className="portrait-cheek-blush">
        <ellipse cx="47" cy="70" rx="6.5" ry="4" fill={`url(#blush_${uid})`} />
        <ellipse cx="73" cy="70" rx="6.5" ry="4" fill={`url(#blush_${uid})`} />
      </g>

      {/* Front Hair Waves / Sideburns */}
      {isLadyModern ? (
        <path
          d="M 39 58 Q 41 43 57 40 Q 67 45 78 48 Q 82 54 80 61 Q 78 49 62 45 Q 47 45 39 58 Z"
          fill={hairFill}
        />
      ) : !isLadyTraditional ? (
        <path
          d="M 39 58 Q 40 42 60 40 Q 80 42 81 58 Q 78 49 60 48 Q 43 49 39 58 Z"
          fill={hairFill}
        />
      ) : null}

      {/* Expressive Arched Eyebrows */}
      <path
        d={`M 45 ${55.8 + browLift} Q 51 ${53.2 + browLift} 56.5 ${55.4 + browLift}`}
        stroke={hairFill}
        strokeWidth={isFemale ? '1.65' : '2.15'}
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={`M 63.5 ${55.4 + rightBrowLift} Q 69 ${53.2 + rightBrowLift} 75 ${55.8 + rightBrowLift}`}
        stroke={hairFill}
        strokeWidth={isFemale ? '1.65' : '2.15'}
        fill="none"
        strokeLinecap="round"
      />

      {/* Almond Eyes with Warm Irises, Lashes & Cinema Catchlights */}
      <g data-layer="eyes">
        {/* Left eye */}
        <path
          d="M 46.2 61.5 Q 51.2 58.6 56 61.5 Q 51.2 64.2 46.2 61.5 Z"
          fill="#fbf8f2"
        />
        <g className="portrait-iris-group">
          <circle cx="51.2" cy="61.4" r="2.35" fill="#3a2419" />
          <circle cx="51.2" cy="61.4" r="1.2" fill="#140d09" />
          <circle cx="52.1" cy="60.5" r="0.75" fill="#ffffff" />
        </g>
        <path
          d="M 45.6 61.2 Q 51.2 58.0 56.4 61.4"
          stroke="#1c1410"
          strokeWidth={isFemale ? '1.55' : '1.25'}
          fill="none"
          strokeLinecap="round"
        />
        {/* Right eye */}
        <path
          d="M 64 61.5 Q 68.8 58.6 73.8 61.5 Q 68.8 64.2 64 61.5 Z"
          fill="#fbf8f2"
        />
        <g className="portrait-iris-group">
          <circle cx="68.8" cy="61.4" r="2.35" fill="#3a2419" />
          <circle cx="68.8" cy="61.4" r="1.2" fill="#140d09" />
          <circle cx="69.7" cy="60.5" r="0.75" fill="#ffffff" />
        </g>
        <path
          d="M 63.6 61.4 Q 68.8 58.0 74.4 61.2"
          stroke="#1c1410"
          strokeWidth={isFemale ? '1.55' : '1.25'}
          fill="none"
          strokeLinecap="round"
        />
      </g>

      {/* Sculpted Nose Bridge & Soft Shadow */}
      <path
        d="M 60 60 L 59.3 69.2 Q 60 70.6 61.8 69.5"
        stroke="#a77856"
        strokeWidth="1.05"
        fill="none"
        strokeLinecap="round"
      />

      {/* Refined 1947 Mustache for Male Characters */}
      {!isFemale && (
        <path
          d={
            isKamal
              ? 'M 49 74.5 Q 55 71.5 60 73.2 Q 65 71.5 71 74.5 Q 65 76 60 74.8 Q 55 76 49 74.5 Z'
              : 'M 50.5 73.8 Q 55.5 71.4 60 73.1 Q 64.5 71.4 69.5 73.8'
          }
          stroke="#1e1612"
          fill={isKamal ? '#271e19' : 'none'}
          strokeWidth={isKamal ? '1.3' : '2.1'}
          strokeLinecap="round"
        />
      )}

      {/* Sculpted Lips */}
      <path
        d={mouthCurve}
        stroke={lipColor}
        strokeWidth={isFemale ? '2.5' : '1.85'}
        fill="none"
        strokeLinecap="round"
      />
      {isFemale && (
        <path
          d="M 54 79.4 Q 60 82.6 66 79.4"
          stroke="#d16c68"
          strokeWidth="1.2"
          fill="none"
          strokeLinecap="round"
          opacity="0.7"
        />
      )}

      {/* Headwear: Classic 1947 Crimson Tarboosh or Baladi Turban */}
      {hasTarboosh && (
        <g data-layer="hat-tarboosh">
          <path
            d="M 38.5 46 Q 60 49 81.5 46 L 76.5 18 Q 60 15.5 43.5 18 Z"
            fill={`url(#tarb_${uid})`}
            stroke="#4c0d13"
            strokeWidth="1.1"
          />
          <path
            d="M 43.5 18 Q 60 20.5 76.5 18"
            fill="none"
            stroke="#590f15"
            strokeWidth="1.4"
          />
          {/* Draped black silk tassel */}
          <path
            d="M 48 18.5 Q 42 23 41 44"
            stroke="#171414"
            strokeWidth="3.2"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M 41 42 L 39.5 49 M 41.5 42 L 42.5 49"
            stroke="#171414"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      )}

      {isBaladi && (
        <g data-layer="hat-baladi">
          <path
            d="M 37 48 Q 37 28 60 27 Q 83 28 83 48 Q 60 51 37 48 Z"
            fill="#f2ead9"
            stroke="#baa88c"
            strokeWidth="1.1"
          />
          <path
            d="M 39 42 Q 60 45 81 42"
            fill="none"
            stroke="#c7b699"
            strokeWidth="1.2"
          />
        </g>
      )}
      </svg>
    </div>
  );
}
