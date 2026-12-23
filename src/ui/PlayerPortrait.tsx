import type { ResolvedPlayerVisuals } from '../sim/rules';

interface PlayerPortraitProps {
  visuals: ResolvedPlayerVisuals;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Layered 1947 Cairo Paper-Doll SVG Portrait driven directly by
 * `resolvePlayerVisuals` (RulePack appearanceUnlocks + equipped slots).
 */
export function PlayerPortrait({
  visuals,
  size = 'md',
  className = '',
}: PlayerPortraitProps) {
  const { bodyStyle, headStyle, hatStyle, hasSilverCane, hasMonocle } = visuals;

  const isElite =
    bodyStyle === 'soliman_tailored' || hatStyle === 'tarboosh_velvet';

  const dim = size === 'sm' ? 38 : size === 'lg' ? 132 : 96;

  return (
    <svg
      viewBox="0 0 120 140"
      width={dim}
      height={Math.round((dim * 140) / 120)}
      className={`player-portrait-svg player-portrait-${size} ${className}`.trim()}
      role="img"
      aria-label="1947 Cairo Player Portrait"
    >
      <defs>
        <linearGradient id="p47Bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isElite ? '#2a2218' : '#241e19'} />
          <stop offset="100%" stopColor={isElite ? '#18130d' : '#191512'} />
        </linearGradient>
        <linearGradient id="p47Velvet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6c1018" />
          <stop offset="50%" stopColor="#9d1b26" />
          <stop offset="100%" stopColor="#5c0d14" />
        </linearGradient>
        <linearGradient id="p47Silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>

      {/* Studio Portrait Backdrop */}
      <rect width="120" height="140" fill="url(#p47Bg)" rx="8" />
      <rect
        x="3.5"
        y="3.5"
        width="113"
        height="133"
        rx="6"
        fill="none"
        stroke={isElite ? '#c8a357' : '#6c5a43'}
        strokeWidth={isElite ? '1.6' : '1'}
        strokeOpacity="0.65"
      />

      {/* Body / Attire Layer */}
      {bodyStyle === 'baladi_galabeya' && (
        <g data-layer="body-baladi">
          {/* Crisp cream galabeya shoulders */}
          <ellipse cx="60" cy="130" rx="45" ry="29" fill="#ece2cc" />
          {/* Warm brown sediri vest */}
          <path
            d="M 28 112 Q 44 102 52 104 L 54 140 L 22 140 Z"
            fill="#5e4633"
          />
          <path
            d="M 92 112 Q 76 102 68 104 L 66 140 L 98 140 Z"
            fill="#5e4633"
          />
          {/* Galabeya placket & embroidery */}
          <line
            x1="60"
            y1="103"
            x2="60"
            y2="132"
            stroke="#9a7d55"
            strokeWidth="2.2"
          />
          <circle cx="60" cy="112" r="1.4" fill="#7c5e3a" />
          <circle cx="60" cy="120" r="1.4" fill="#7c5e3a" />
        </g>
      )}

      {bodyStyle === 'effendi_suit' && (
        <g data-layer="body-effendi">
          {/* 1947 Wool Effendi Suit */}
          <ellipse cx="60" cy="130" rx="45" ry="29" fill="#3e4b5c" />
          {/* Crisp white shirt V */}
          <polygon points="48,101 72,101 60,130" fill="#f5efe2" />
          {/* Classic burgundy tie */}
          <polygon points="57,104 63,104 64.5,127 60,133 55.5,127" fill="#7f2329" />
          {/* Suit lapels */}
          <polygon points="48,101 38,116 53,128" fill="#303b49" />
          <polygon points="72,101 82,116 67,128" fill="#303b49" />
        </g>
      )}

      {bodyStyle === 'soliman_tailored' && (
        <g data-layer="body-soliman">
          {/* Bespoke Soliman Pasha double-breasted charcoal-navy suit */}
          <ellipse cx="60" cy="130" rx="46" ry="30" fill="#1e2430" />
          {/* Subtle tailored pinstripes */}
          <line x1="34" y1="112" x2="34" y2="140" stroke="#364154" strokeWidth="0.9" />
          <line x1="42" y1="108" x2="42" y2="140" stroke="#364154" strokeWidth="0.9" />
          <line x1="78" y1="108" x2="78" y2="140" stroke="#364154" strokeWidth="0.9" />
          <line x1="86" y1="112" x2="86" y2="140" stroke="#364154" strokeWidth="0.9" />
          {/* Ivory shirt & crimson silk tie */}
          <polygon points="49,101 71,101 60,127" fill="#faf5ea" />
          <polygon points="57,104 63,104 64,125 60,130 56,125" fill="#9a1d28" />
          {/* Wide peak lapels */}
          <polygon points="49,101 34,114 53,129" fill="#151a23" />
          <polygon points="71,101 86,114 67,129" fill="#151a23" />
          {/* Silk pocket square */}
          <polygon points="75,121 86,118 84,126 75,126" fill="#f7f1e3" />
          {/* Gold lapel pin & watch chain glint */}
          <circle cx="44" cy="116" r="1.9" fill="#e2b95b" />
          <path
            d="M 46 135 Q 60 139 74 135"
            fill="none"
            stroke="#d4a94d"
            strokeWidth="1.2"
          />
        </g>
      )}

      {/* Neck & Head */}
      <rect x="52" y="88" width="16" height="17" rx="5" fill="#d3a27a" />
      <ellipse cx="60" cy="67" rx="22" ry="25" fill="#dfb38d" />

      {/* Ears */}
      <ellipse cx="37.5" cy="68" rx="3.4" ry="5.6" fill="#d4a37b" />
      <ellipse cx="82.5" cy="68" rx="3.4" ry="5.6" fill="#d4a37b" />

      {/* Hair / Grooming Layer */}
      {headStyle === 'film_star' ? (
        <g data-layer="head-film-star">
          {/* Sculpted 1940s Cairo matinee-idol side-wave hair */}
          <path
            d="M 37 64 Q 36 44 60 42 Q 84 44 83 64 Q 79 52 60 51 Q 44 51 37 64 Z"
            fill="#1c1613"
          />
          <path
            d="M 43 49 Q 57 44 73 49"
            fill="none"
            stroke="#4a3b31"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Sculpted arched brows */}
          <path
            d="M 45 59 Q 51 56 56 58.5"
            stroke="#1e1714"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M 64 58.5 Q 69 56 75 59"
            stroke="#1e1714"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          {/* Expressive eyes with cinema catchlights */}
          <circle cx="51" cy="64" r="2.6" fill="#1a1411" />
          <circle cx="69" cy="64" r="2.6" fill="#1a1411" />
          <circle cx="51.9" cy="63.1" r="0.85" fill="#ffffff" />
          <circle cx="69.9" cy="63.1" r="0.85" fill="#ffffff" />
          {/* Sharp pencil mustache */}
          <path
            d="M 48 76 Q 54 73.5 60 75.5 Q 66 73.5 72 76"
            stroke="#1b1411"
            strokeWidth="2.6"
            fill="none"
            strokeLinecap="round"
          />
          {/* Confident warm smile */}
          <path
            d="M 52 81.5 Q 60 85.5 68 81.5"
            stroke="#744035"
            strokeWidth="1.9"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g data-layer="head-classic">
          {/* Neat classic 1947 side-part hair */}
          <path
            d="M 38 63 Q 40 46 60 45 Q 80 46 82 63 Q 78 55 60 54 Q 43 55 38 63 Z"
            fill="#241c18"
          />
          {/* Classic straight brows */}
          <line x1="46" y1="59" x2="56" y2="59" stroke="#241c18" strokeWidth="2" />
          <line x1="64" y1="59" x2="74" y2="59" stroke="#241c18" strokeWidth="2" />
          {/* Eyes */}
          <circle cx="51" cy="64" r="2.4" fill="#1e1815" />
          <circle cx="69" cy="64" r="2.4" fill="#1e1815" />
          {/* Classic neat mustache */}
          <rect x="50" y="74" width="20" height="3.6" rx="1.8" fill="#241c18" />
          {/* Gentle expression */}
          <path
            d="M 53 82 Q 60 84.5 67 82"
            stroke="#6d3d33"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Hat Layer */}
      {hatStyle === 'taqiya_baladi' && (
        <g data-layer="hat-taqiya">
          <path
            d="M 39 51 A 21 17 0 0 1 81 51 Z"
            fill="#f2ead9"
            stroke="#cbbba0"
            strokeWidth="1"
          />
          <line x1="41" y1="48" x2="79" y2="48" stroke="#d5c6ab" strokeWidth="1" />
        </g>
      )}

      {hatStyle === 'tarboosh_classic' && (
        <g data-layer="hat-tarboosh-classic">
          <polygon points="39,49 81,49 76,22 44,22" fill="#8f1f26" />
          <line x1="44" y1="22" x2="76" y2="22" stroke="#6c141a" strokeWidth="2" />
          {/* Black silk tassel */}
          <path
            d="M 75 26 Q 82 35 83 51"
            stroke="#161414"
            strokeWidth="2.8"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}

      {hatStyle === 'tarboosh_velvet' && (
        <g data-layer="hat-tarboosh-velvet">
          <polygon points="38,49 82,49 77,18 43,18" fill="url(#p47Velvet)" />
          <line x1="43" y1="18" x2="77" y2="18" stroke="#4d0a10" strokeWidth="2.2" />
          {/* Velvet sheen band */}
          <line
            x1="46"
            y1="26"
            x2="51"
            y2="46"
            stroke="#c9404b"
            strokeWidth="2"
            strokeOpacity="0.45"
          />
          {/* Rich braided tassel */}
          <path
            d="M 76 23 Q 84 34 85 53"
            stroke="#141212"
            strokeWidth="3.4"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="85" cy="54" r="2.2" fill="#141212" />
        </g>
      )}

      {/* Accessories Layer */}
      {hasMonocle && (
        <g data-layer="accessory-monocle">
          <circle
            cx="69"
            cy="64"
            r="6.8"
            fill="#e0f2fe"
            fillOpacity="0.18"
            stroke="#d8ae4e"
            strokeWidth="1.6"
          />
          <path
            d="M 75.5 67 Q 81 86 76 113"
            fill="none"
            stroke="#d8ae4e"
            strokeWidth="1.1"
            strokeDasharray="2 1.4"
          />
        </g>
      )}

      {hasSilverCane && (
        <g data-layer="accessory-silver-cane">
          {/* Ebony shaft */}
          <line
            x1="96"
            y1="95"
            x2="108"
            y2="138"
            stroke="#1a1716"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          {/* Silver crook handle */}
          <path
            d="M 96 95 Q 92 84 101 82 Q 108 81 107 89"
            fill="none"
            stroke="url(#p47Silver)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle cx="96" cy="95" r="2.6" fill="#e2e8f0" />
        </g>
      )}
    </svg>
  );
}
