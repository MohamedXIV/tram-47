import type { ExpressionId } from '../sim/types';

interface CharacterPortraitProps {
  speakerId: string;
  expression: ExpressionId;
}

/**
 * Distinct 2D animated portraits for the 1947 Cairo neighborhood cast.
 * Reacts visually to expression state (eyebrows, smile curvature, eyes).
 */
export function CharacterPortrait({
  speakerId,
  expression,
}: CharacterPortraitProps) {
  const browOffset = expression === 'curious' ? -3 : expression === 'encouraging' ? -1.5 : 0;
  const mouthPath =
    expression === 'curious'
      ? 'M 52 75 Q 60 73 68 75'
      : expression === 'knowing'
        ? 'M 50 74 Q 62 79 71 72'
        : 'M 49 73 Q 60 82 71 73';

  if (speakerId === 'madame_amina') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#251f1c" rx="6" />
        {/* Burgundy shawl shoulders */}
        <ellipse cx="60" cy="128" rx="44" ry="27" fill="#73292d" />
        <path d="M 42 104 Q 60 116 78 104 L 74 134 L 46 134 Z" fill="#dfd3be" />
        {/* Coiffed silver-streaked hair */}
        <circle cx="60" cy="56" r="29" fill="#5e5650" />
        <ellipse cx="60" cy="36" rx="22" ry="10" fill="#7c736b" />
        {/* Face */}
        <circle cx="60" cy="64" r="23" fill="#ddb38f" />
        {/* Brows & eyes */}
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
        {/* Warm smile */}
        <path d={mouthPath} stroke="#7a3b34" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (speakerId === 'nadia') {
    return (
      <svg viewBox="0 0 120 140" className="portrait-svg">
        <rect width="120" height="140" fill="#1e2226" rx="6" />
        {/* Tailored 1940s teal coat & cream collar */}
        <ellipse cx="60" cy="128" rx="42" ry="26" fill="#284952" />
        <polygon points="46,102 74,102 60,124" fill="#f2eadb" />
        {/* Wavy dark 1940s bob */}
        <circle cx="60" cy="57" r="29" fill="#231b17" />
        <rect x="33" y="57" width="54" height="32" rx="12" fill="#231b17" />
        {/* Face */}
        <circle cx="60" cy="64" r="22" fill="#e5be9b" />
        {/* Brows & expressive eyes */}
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
        {/* Smile */}
        <path d={mouthPath} stroke="#8b2f35" strokeWidth="2.4" fill="none" strokeLinecap="round" />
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
