import type { ActorEntity } from '../sim/cast';
import type { ExpressionId } from '../sim/types';

interface CharacterPortraitProps {
  speakerId: string;
  expression: ExpressionId;
  archetype?: ActorEntity['appearance']['archetype'];
}

/**
 * Distinct 2D animated portraits for the 1947 Cairo neighborhood cast across districts,
 * plus period-authentic silhouettes for Tier-3 generated background passersby.
 */
export function CharacterPortrait({
  speakerId,
  expression,
  archetype,
}: CharacterPortraitProps) {
  const browOffset =
    expression === 'curious' ? -3 : expression === 'encouraging' ? -1.5 : 0;
  const mouthPath =
    expression === 'curious'
      ? 'M 52 75 Q 60 73 68 75'
      : expression === 'knowing'
        ? 'M 50 74 Q 62 79 71 72'
        : 'M 49 73 Q 60 82 71 73';

  if (speakerId.startsWith('bg_') && archetype) {
    const isLady = archetype === 'lady_modern' || archetype === 'lady_traditional';
    const coatFill =
      archetype === 'effendi'
        ? '#394652'
        : archetype === 'baladi'
          ? '#5b4d3e'
          : archetype === 'lady_modern'
            ? '#47364c'
            : archetype === 'lady_traditional'
              ? '#2e2b2a'
              : '#4a4338';
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#221f1c" rx="6" />
        <ellipse cx="60" cy="128" rx="43" ry="26" fill={coatFill} />
        <circle cx="60" cy="64" r="22" fill="#d5a983" />
        {archetype === 'effendi' && (
          <>
            <polygon points="40,45 80,45 75,26 45,26" fill="#8f2424" />
            <line x1="75" y1="30" x2="81" y2="48" stroke="#181412" strokeWidth="2.4" />
          </>
        )}
        {archetype === 'baladi' && (
          <path d="M 38 50 A 22 18 0 0 1 82 50 Z" fill="#ece5d6" />
        )}
        {archetype === 'lady_traditional' && (
          <path d="M 32 58 Q 60 22 88 58 L 84 96 L 36 96 Z" fill="#2b2624" opacity="0.88" />
        )}
        {archetype === 'lady_modern' && (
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

  if (speakerId === 'moallem_abdo') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#2a221b" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#5c4d3c" />
        <rect x="44" y="106" width="32" height="28" fill="#ece4d4" rx="4" />
        <circle cx="60" cy="64" r="24" fill="#c9936a" />
        <path d="M 36 52 A 24 20 0 0 1 84 52 Z" fill="#f3ece0" />
        <path
          d={`M 45 ${54 + browOffset} L 56 ${54 + browOffset}`}
          stroke="#261e1a"
          strokeWidth="2.4"
        />
        <path
          d={`M 64 ${54 + browOffset} L 75 ${54 + browOffset}`}
          stroke="#261e1a"
          strokeWidth="2.4"
        />
        <circle cx="51" cy="60" r="2.6" fill="#1e1916" />
        <circle cx="69" cy="60" r="2.6" fill="#1e1916" />
        <rect x="42" y="69" width="36" height="6" rx="3" fill="#261e1a" />
      </svg>
    );
  }

  if (speakerId === 'umm_ibrahim') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#231f1d" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#282524" />
        <path d="M 44 104 L 76 104 L 72 134 L 48 134 Z" fill="#8b3a2e" />
        <circle cx="60" cy="59" r="30" fill="#332d2a" />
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
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (speakerId === 'madame_amina') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#251f1c" rx="6" />
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#73292d" />
        <path
          d="M 42 104 Q 60 116 78 104 L 74 134 L 46 134 Z"
          fill="#dfd3be"
        />
        <circle cx="60" cy="56" r="29" fill="#5e5650" />
        <ellipse cx="60" cy="36" rx="22" ry="10" fill="#7c736b" />
        <circle cx="60" cy="64" r="23" fill="#ddb38f" />
        <path
          d={`M 45 ${54 + browOffset} Q 51 ${51 + browOffset} 56 ${54 + browOffset}`}
          stroke="#3e352f"
          strokeWidth="2"
          fill="none"
        />
        <path
          d={`M 64 ${54 + browOffset} Q 69 ${51 + browOffset} 75 ${54 + browOffset}`}
          stroke="#3e352f"
          strokeWidth="2"
          fill="none"
        />
        <circle cx="51" cy="60" r="2.5" fill="#1e1916" />
        <circle cx="69" cy="60" r="2.5" fill="#1e1916" />
        <path
          d={mouthPath}
          stroke="#7a3b34"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (speakerId === 'nadia') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#1e2226" rx="6" />
        <ellipse cx="60" cy="128" rx="42" ry="26" fill="#284952" />
        <polygon points="46,102 74,102 60,124" fill="#f2eadb" />
        <circle cx="60" cy="57" r="29" fill="#231b17" />
        <rect x="33" y="57" width="54" height="32" rx="12" fill="#231b17" />
        <circle cx="60" cy="64" r="22" fill="#e5be9b" />
        <path
          d={`M 46 ${54 + browOffset} Q 51 ${51 + browOffset} 56 ${54 + browOffset}`}
          stroke="#231b17"
          strokeWidth="1.8"
          fill="none"
        />
        <path
          d={`M 64 ${54 + browOffset} Q 69 ${51 + browOffset} 74 ${54 + browOffset}`}
          stroke="#231b17"
          strokeWidth="1.8"
          fill="none"
        />
        <circle cx="51" cy="60" r="2.6" fill="#1b1512" />
        <circle cx="69" cy="60" r="2.6" fill="#1b1512" />
        <circle cx="52" cy="59" r="0.8" fill="#ffffff" />
        <circle cx="70" cy="59" r="0.8" fill="#ffffff" />
        <path
          d={mouthPath}
          stroke="#8b2f35"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Default: Amm Hassan (Doorman)
  return (
    <svg viewBox="0 0 120 140" className="portrait-svg">
      <rect width="120" height="140" fill="#231f1b" rx="6" />
      <ellipse cx="60" cy="128" rx="42" ry="26" fill="#3f352e" />
      <circle cx="60" cy="64" r="24" fill="#c9976f" />
      <ellipse cx="60" cy="39" rx="28" ry="15" fill="#efe8da" />
      <rect x="48" y="29" width="24" height="8" fill="#8b1e24" rx="2" />
      <path
        d={`M 46 ${54 + browOffset} L 56 ${54 + browOffset}`}
        stroke="#2b2420"
        strokeWidth="2.2"
      />
      <path
        d={`M 64 ${54 + browOffset} L 74 ${54 + browOffset}`}
        stroke="#2b2420"
        strokeWidth="2.2"
      />
      <circle cx="51" cy="60" r="2.6" fill="#1e1916" />
      <circle cx="69" cy="60" r="2.6" fill="#1e1916" />
      <rect x="46" y="71" width="28" height="5" rx="2.5" fill="#e5e0d8" />
    </svg>
  );
}
