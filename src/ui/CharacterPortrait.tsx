import { getNamedActor, type ActorEntity } from '../sim/cast';
import type { ExpressionId } from '../sim/types';

interface CharacterPortraitProps {
  speakerId: string;
  expression: ExpressionId;
  archetype?: ActorEntity['appearance']['archetype'];
}

/**
 * Phase 8 (T-32) — Golden-Age 1947 Cairo Beautified Portraits.
 * Renders refined portraits for the clean-slate data-driven cast and falls back
 * seamlessly to archetype-driven portraits for any future Creation Studio NPC.
 */
export function CharacterPortrait({
  speakerId,
  expression,
  archetype,
}: CharacterPortraitProps) {
  const browOffset =
    expression === 'curious' ? -2.5 : expression === 'encouraging' ? -1.2 : 0;
  const mouthPath =
    expression === 'curious'
      ? 'M 52 76 Q 60 74 68 76'
      : expression === 'knowing'
        ? 'M 50 75 Q 62 80 71 73'
        : 'M 49 74 Q 60 82 71 74';

  const resolvedActor = getNamedActor(speakerId);
  const effectiveArchetype =
    archetype ?? resolvedActor?.appearance.archetype ?? 'effendi';

  if (speakerId === 'layla_mansour') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#1d2428" rx="6" />
        <ellipse cx="60" cy="128" rx="43" ry="26" fill="#215e5c" />
        <polygon points="45,104 75,104 60,124" fill="#f5ede0" />
        <circle cx="60" cy="57" r="29" fill="#231914" />
        <rect x="33" y="57" width="54" height="32" rx="14" fill="#231914" />
        <circle cx="60" cy="64" r="21" fill="#e6bf9c" />
        <path
          d={`M 46 ${54 + browOffset} Q 51 ${51 + browOffset} 56 ${54 + browOffset}`}
          stroke="#231914"
          strokeWidth="1.8"
          fill="none"
        />
        <path
          d={`M 64 ${54 + browOffset} Q 69 ${51 + browOffset} 74 ${54 + browOffset}`}
          stroke="#231914"
          strokeWidth="1.8"
          fill="none"
        />
        <circle cx="51" cy="60" r="2.6" fill="#1b1410" />
        <circle cx="69" cy="60" r="2.6" fill="#1b1410" />
        <circle cx="52" cy="59" r="0.9" fill="#ffffff" />
        <circle cx="70" cy="59" r="0.9" fill="#ffffff" />
        <path
          d={mouthPath}
          stroke="#9d373d"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (speakerId === 'farid_shawky') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#231f1b" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#b48c60" />
        <polygon points="48,104 72,104 60,126" fill="#f3ead8" />
        <polygon points="57,108 63,108 61,126 59,126" fill="#7c2026" />
        <circle cx="60" cy="64" r="22" fill="#d9ab88" />
        <polygon points="40,46 80,46 75,24 45,24" fill="#8f2424" />
        <line x1="75" y1="28" x2="82" y2="48" stroke="#181412" strokeWidth="2.4" />
        <path
          d={`M 45 ${55 + browOffset} Q 51 ${53 + browOffset} 56 ${55 + browOffset}`}
          stroke="#241b16"
          strokeWidth="2.1"
          fill="none"
        />
        <path
          d={`M 64 ${55 + browOffset} Q 69 ${53 + browOffset} 75 ${55 + browOffset}`}
          stroke="#241b16"
          strokeWidth="2.1"
          fill="none"
        />
        <circle cx="51" cy="61" r="2.5" fill="#1c1512" />
        <circle cx="69" cy="61" r="2.5" fill="#1c1512" />
        <path d="M 50 70 Q 60 67 70 70" stroke="#241b16" strokeWidth="2.4" fill="none" />
        <path
          d={mouthPath}
          stroke="#7b4238"
          strokeWidth="2.1"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (speakerId === 'hanem_safiya') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#251f1c" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#73292d" />
        <path d="M 42 104 Q 60 116 78 104 L 74 134 L 46 134 Z" fill="#efe4d0" />
        <circle cx="60" cy="56" r="29" fill="#5e5650" />
        <ellipse cx="60" cy="36" rx="22" ry="10" fill="#7c736b" />
        <circle cx="60" cy="64" r="22" fill="#ddb38f" />
        <path
          d={`M 45 ${54 + browOffset} Q 51 ${51 + browOffset} 56 ${54 + browOffset}`}
          stroke="#3e352f"
          strokeWidth="1.9"
          fill="none"
        />
        <path
          d={`M 64 ${54 + browOffset} Q 69 ${51 + browOffset} 75 ${54 + browOffset}`}
          stroke="#3e352f"
          strokeWidth="1.9"
          fill="none"
        />
        <circle cx="51" cy="60" r="2.5" fill="#1e1916" />
        <circle cx="69" cy="60" r="2.5" fill="#1e1916" />
        <path
          d={mouthPath}
          stroke="#7a3b34"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (speakerId === 'ostaz_kamal') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#28211b" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#4f3e2f" />
        <rect x="46" y="106" width="28" height="28" fill="#ece4d4" rx="4" />
        <circle cx="60" cy="64" r="22" fill="#cfa07a" />
        <polygon points="41,47 79,47 74,27 46,27" fill="#852226" />
        <path
          d={`M 45 ${54 + browOffset} L 56 ${54 + browOffset}`}
          stroke="#261e1a"
          strokeWidth="2.2"
        />
        <path
          d={`M 64 ${54 + browOffset} L 75 ${54 + browOffset}`}
          stroke="#261e1a"
          strokeWidth="2.2"
        />
        <circle cx="51" cy="60" r="2.5" fill="#1e1916" />
        <circle cx="69" cy="60" r="2.5" fill="#1e1916" />
        <rect x="46" y="69" width="28" height="5" rx="2.5" fill="#3a2f2a" />
      </svg>
    );
  }

  if (speakerId === 'sitt_neamat') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#231f1d" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#2c3340" />
        <path d="M 44 104 L 76 104 L 72 134 L 48 134 Z" fill="#9a4a38" />
        <circle cx="60" cy="59" r="29" fill="#332d2a" />
        <circle cx="60" cy="64" r="21" fill="#d7aa84" />
        <path
          d={`M 46 ${54 + browOffset} Q 51 ${51 + browOffset} 56 ${54 + browOffset}`}
          stroke="#28201b"
          strokeWidth="1.9"
          fill="none"
        />
        <path
          d={`M 64 ${54 + browOffset} Q 69 ${51 + browOffset} 74 ${54 + browOffset}`}
          stroke="#28201b"
          strokeWidth="1.9"
          fill="none"
        />
        <circle cx="51" cy="60" r="2.4" fill="#1e1916" />
        <circle cx="69" cy="60" r="2.4" fill="#1e1916" />
        <path
          d={mouthPath}
          stroke="#7a3b34"
          strokeWidth="2.3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Generic data-driven fallback for any Creation Studio NPC or Tier-3 Passerby
  const isLady =
    effectiveArchetype === 'lady_modern' ||
    effectiveArchetype === 'lady_traditional';
  const coatFill =
    effectiveArchetype === 'effendi'
      ? '#394652'
      : effectiveArchetype === 'baladi'
        ? '#5b4d3e'
        : effectiveArchetype === 'lady_modern'
          ? '#3b5856'
          : effectiveArchetype === 'lady_traditional'
            ? '#2e2b2a'
            : '#4a4338';

  return (
    <svg viewBox="0 0 120 140" className="portrait-svg">
      <rect width="120" height="140" fill="#221f1c" rx="6" />
      <ellipse cx="60" cy="128" rx="43" ry="26" fill={coatFill} />
      <circle cx="60" cy="64" r="22" fill="#d5a983" />
      {effectiveArchetype === 'effendi' && (
        <>
          <polygon points="40,45 80,45 75,26 45,26" fill="#8f2424" />
          <line x1="75" y1="30" x2="81" y2="48" stroke="#181412" strokeWidth="2.4" />
        </>
      )}
      {effectiveArchetype === 'baladi' && (
        <path d="M 38 50 A 22 18 0 0 1 82 50 Z" fill="#ece5d6" />
      )}
      {effectiveArchetype === 'lady_traditional' && (
        <path d="M 32 58 Q 60 22 88 58 L 84 96 L 36 96 Z" fill="#2b2624" opacity="0.88" />
      )}
      {effectiveArchetype === 'lady_modern' && (
        <path d="M 36 60 Q 60 28 84 60 Q 84 82 78 88 L 42 88 Q 36 82 36 60 Z" fill="#2b211c" />
      )}
      {isLady && <circle cx="60" cy="64" r="20" fill="#dbb28f" />}
      <circle cx="51" cy="61" r="2.3" fill="#1e1916" />
      <circle cx="69" cy="61" r="2.3" fill="#1e1916" />
      <path
        d={mouthPath}
        stroke="#5c362e"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
