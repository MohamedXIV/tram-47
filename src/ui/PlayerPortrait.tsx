import type { ResolvedPlayerVisuals } from '../sim/rules';

interface PlayerPortraitProps {
  visuals: ResolvedPlayerVisuals;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Phase 9 (T-36) — Golden-Age 1947 Cairo Cinema Beautified Player Portrait.
 * Driven directly by `resolvePlayerVisuals` (RulePack appearanceUnlocks + equipped slots),
 * styled with warm parchment backdrop, sculpted jawline, almond eyes with cinema catchlights,
 * tailored camel/Soliman Pasha suits, and shaded crimson/velvet tarboosh.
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
        <radialGradient id="p47Bg" cx="50%" cy="38%" r="72%">
          <stop offset="0%" stopColor={isElite ? '#f7f0e2' : '#f4ebda'} />
          <stop offset="72%" stopColor={isElite ? '#e9d8bc' : '#e5d5b8'} />
          <stop offset="100%" stopColor={isElite ? '#d2b789' : '#cfb892'} />
        </radialGradient>
        <linearGradient id="p47Skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e5ba95" />
          <stop offset="76%" stopColor="#dfb18b" />
          <stop offset="100%" stopColor="#c49068" />
        </linearGradient>
        <linearGradient id="p47Tarboosh" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#72161c" />
          <stop offset="48%" stopColor="#a0242c" />
          <stop offset="100%" stopColor="#611218" />
        </linearGradient>
        <linearGradient id="p47Velvet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#5e0d15" />
          <stop offset="48%" stopColor="#9c1a27" />
          <stop offset="100%" stopColor="#4f0a11" />
        </linearGradient>
        <linearGradient id="p47Silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <radialGradient id="p47Blush" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#cf7366" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#cf7366" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm Studio Portrait Backdrop */}
      <rect width="120" height="140" fill="url(#p47Bg)" rx="8" />
      <rect
        x="3.5"
        y="3.5"
        width="113"
        height="133"
        rx="6"
        fill="none"
        stroke={isElite ? '#b98f3f' : '#9c835d'}
        strokeWidth={isElite ? '1.6' : '1.1'}
        strokeOpacity="0.72"
      />

      {/* Body / Attire Layer */}
      {bodyStyle === 'baladi_galabeya' && (
        <g data-layer="body-baladi">
          {/* Crisp cream galabeya shoulders */}
          <path
            d="M 14 140 Q 18 106 44 99 L 76 99 Q 102 106 106 140 Z"
            fill="#f1e8d6"
            stroke="#9a8568"
            strokeWidth="1.2"
          />
          {/* Warm brown sediri vest */}
          <path
            d="M 24 109 Q 42 100 52 102 L 54 140 L 18 140 Z"
            fill="#5e4633"
            stroke="#36271c"
            strokeWidth="1"
          />
          <path
            d="M 96 109 Q 78 100 68 102 L 66 140 L 102 140 Z"
            fill="#5e4633"
            stroke="#36271c"
            strokeWidth="1"
          />
          {/* Galabeya placket & embroidery */}
          <line
            x1="60"
            y1="101"
            x2="60"
            y2="134"
            stroke="#9a7d55"
            strokeWidth="2.1"
          />
          <circle cx="60" cy="112" r="1.4" fill="#7c5e3a" />
          <circle cx="60" cy="121" r="1.4" fill="#7c5e3a" />
        </g>
      )}

      {bodyStyle === 'effendi_suit' && (
        <g data-layer="body-effendi">
          {/* 1947 Golden-Age Cairo Tailored Camel Suit */}
          <path
            d="M 14 140 Q 18 104 44 98 L 76 98 Q 102 104 106 140 Z"
            fill="#b68d5e"
            stroke="#593f26"
            strokeWidth="1.2"
          />
          {/* Matching tailored waistcoat */}
          <polygon
            points="46,101 74,101 69,140 51,140"
            fill="#c39c6d"
            stroke="#735334"
            strokeWidth="0.9"
          />
          {/* Crisp ivory shirt V */}
          <polygon
            points="49,97 71,97 60,127"
            fill="#f9f3e7"
            stroke="#cfc1a8"
            strokeWidth="0.7"
          />
          {/* Classic burgundy silk tie + gold tie-bar */}
          <polygon
            points="57.2,102 62.8,102 64.5,127 60,133 55.5,127"
            fill="#7e1d24"
            stroke="#420c10"
            strokeWidth="0.7"
          />
          <line
            x1="56.5"
            y1="118"
            x2="63.5"
            y2="118"
            stroke="#e4bf68"
            strokeWidth="1.4"
          />
          {/* Peaked suit lapels */}
          <path
            d="M 48 98 L 35 113 L 43 116 L 39 122 L 54 135 L 50 100 Z"
            fill="#a57c4e"
            stroke="#593f26"
            strokeWidth="1.1"
          />
          <path
            d="M 72 98 L 85 113 L 77 116 L 81 122 L 66 135 L 70 100 Z"
            fill="#a57c4e"
            stroke="#593f26"
            strokeWidth="1.1"
          />
        </g>
      )}

      {bodyStyle === 'soliman_tailored' && (
        <g data-layer="body-soliman">
          {/* Bespoke Soliman Pasha double-breasted charcoal-navy suit */}
          <path
            d="M 13 140 Q 17 104 44 98 L 76 98 Q 103 104 107 140 Z"
            fill="#1f2735"
            stroke="#10151e"
            strokeWidth="1.2"
          />
          {/* Subtle tailored pinstripes */}
          <line x1="33" y1="110" x2="33" y2="140" stroke="#364257" strokeWidth="0.9" />
          <line x1="41" y1="106" x2="41" y2="140" stroke="#364257" strokeWidth="0.9" />
          <line x1="79" y1="106" x2="79" y2="140" stroke="#364257" strokeWidth="0.9" />
          <line x1="87" y1="110" x2="87" y2="140" stroke="#364257" strokeWidth="0.9" />
          {/* Ivory shirt & crimson silk tie */}
          <polygon points="49,97 71,97 60,127" fill="#faf5ea" />
          <polygon
            points="57.2,102 62.8,102 64.2,126 60,131 55.8,126"
            fill="#9a1d28"
          />
          <line x1="56.5" y1="118" x2="63.5" y2="118" stroke="#e4bf68" strokeWidth="1.4" />
          {/* Wide peak lapels */}
          <path
            d="M 49 98 L 33 113 L 42 117 L 38 123 L 54 134 L 50 100 Z"
            fill="#151b26"
            stroke="#0e121a"
            strokeWidth="1"
          />
          <path
            d="M 71 98 L 87 113 L 78 117 L 82 123 L 66 134 L 70 100 Z"
            fill="#151b26"
            stroke="#0e121a"
            strokeWidth="1"
          />
          {/* Silk pocket square */}
          <polygon points="75,121 86,118 84,126 75,126" fill="#f7f1e3" />
          {/* Gold lapel pin & watch chain glint */}
          <circle cx="43.5" cy="115" r="1.9" fill="#e2b95b" />
          <path
            d="M 46 135 Q 60 139 74 135"
            fill="none"
            stroke="#d4a94d"
            strokeWidth="1.2"
          />
        </g>
      )}

      {/* Tapered Neck & Under-Chin Shadow */}
      <path
        d="M 50 83 L 50 102 Q 60 108 70 102 L 70 83 Z"
        fill="url(#p47Skin)"
      />
      <path
        d="M 51 86 Q 60 95 69 86 L 69 92 Q 60 98 51 92 Z"
        fill="#be8c66"
        opacity="0.55"
      />

      {/* Ears */}
      <ellipse
        cx="38"
        cy="66"
        rx="3.3"
        ry="5.6"
        fill="#dfb38d"
        stroke="#9b7252"
        strokeWidth="0.8"
      />
      <ellipse
        cx="82"
        cy="66"
        rx="3.3"
        ry="5.6"
        fill="#dfb38d"
        stroke="#9b7252"
        strokeWidth="0.8"
      />

      {/* Sculpted Face Contour */}
      <path
        d="M 39 56 Q 39 38 60 38 Q 81 38 81 56 Q 80 76 70 86 Q 60 91.5 50 86 Q 40 76 39 56 Z"
        fill="url(#p47Skin)"
        stroke="#8d6548"
        strokeWidth="0.95"
      />
      <ellipse cx="47" cy="70" rx="6" ry="3.8" fill="url(#p47Blush)" />
      <ellipse cx="73" cy="70" rx="6" ry="3.8" fill="url(#p47Blush)" />

      {/* Hair / Grooming Layer */}
      {headStyle === 'film_star' ? (
        <g data-layer="head-film-star">
          {/* Sculpted 1940s Cairo matinee-idol side-wave hair */}
          <path
            d="M 38 60 Q 37 42 60 40 Q 83 42 82 60 Q 78 50 60 49 Q 44 49 38 60 Z"
            fill="#1a1411"
          />
          <path
            d="M 44 47 Q 57 42 73 47"
            fill="none"
            stroke="#4a3b31"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Sculpted arched brows */}
          <path
            d="M 45 55.5 Q 51 52.8 56.5 55.2"
            stroke="#1c1512"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M 63.5 55.2 Q 69 52.8 75 55.5"
            stroke="#1c1512"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          {/* Almond eyes with warm iris & cinema catchlights */}
          <path d="M 46.2 61.5 Q 51.2 58.6 56 61.5 Q 51.2 64.2 46.2 61.5 Z" fill="#fbf8f2" />
          <circle cx="51.2" cy="61.4" r="2.4" fill="#3a2419" />
          <circle cx="51.2" cy="61.4" r="1.2" fill="#140d09" />
          <circle cx="52.1" cy="60.5" r="0.8" fill="#ffffff" />
          <path d="M 45.6 61.2 Q 51.2 58.0 56.4 61.4" stroke="#1c1410" strokeWidth="1.3" fill="none" />

          <path d="M 64 61.5 Q 68.8 58.6 73.8 61.5 Q 68.8 64.2 64 61.5 Z" fill="#fbf8f2" />
          <circle cx="68.8" cy="61.4" r="2.4" fill="#3a2419" />
          <circle cx="68.8" cy="61.4" r="1.2" fill="#140d09" />
          <circle cx="69.7" cy="60.5" r="0.8" fill="#ffffff" />
          <path d="M 63.6 61.4 Q 68.8 58.0 74.4 61.2" stroke="#1c1410" strokeWidth="1.3" fill="none" />

          {/* Nose bridge */}
          <path d="M 60 60 L 59.3 69.2 Q 60 70.6 61.8 69.5" stroke="#a77856" strokeWidth="1.05" fill="none" strokeLinecap="round" />

          {/* Sharp Cairo cinema pencil mustache */}
          <path
            d="M 49.5 74.2 Q 55 71.8 60 73.6 Q 65 71.8 70.5 74.2"
            stroke="#1b1411"
            strokeWidth="2.3"
            fill="none"
            strokeLinecap="round"
          />
          {/* Confident warm smile */}
          <path
            d="M 51.5 78.6 Q 60 83.4 68.5 78.6"
            stroke="#85493e"
            strokeWidth="1.95"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      ) : (
        <g data-layer="head-classic">
          {/* Neat classic 1947 side-part hair */}
          <path
            d="M 39 59 Q 40 43 60 41 Q 80 43 81 59 Q 78 51 60 50 Q 43 51 39 59 Z"
            fill="#221a16"
          />
          {/* Classic brows */}
          <path
            d="M 45.5 55.8 Q 51 53.8 56.5 55.5"
            stroke="#221a16"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M 63.5 55.5 Q 69 53.8 74.5 55.8"
            stroke="#221a16"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
          {/* Expressive eyes with iris & catchlights */}
          <path d="M 46.5 61.5 Q 51.2 58.9 55.8 61.5 Q 51.2 64.0 46.5 61.5 Z" fill="#fbf8f2" />
          <circle cx="51.2" cy="61.4" r="2.3" fill="#3a2419" />
          <circle cx="51.2" cy="61.4" r="1.15" fill="#140d09" />
          <circle cx="52.0" cy="60.6" r="0.7" fill="#ffffff" />
          <path d="M 46 61.3 Q 51.2 58.4 56.2 61.4" stroke="#1c1410" strokeWidth="1.2" fill="none" />

          <path d="M 64.2 61.5 Q 68.8 58.9 73.5 61.5 Q 68.8 64.0 64.2 61.5 Z" fill="#fbf8f2" />
          <circle cx="68.8" cy="61.4" r="2.3" fill="#3a2419" />
          <circle cx="68.8" cy="61.4" r="1.15" fill="#140d09" />
          <circle cx="69.6" cy="60.6" r="0.7" fill="#ffffff" />
          <path d="M 63.8 61.4 Q 68.8 58.4 74 61.3" stroke="#1c1410" strokeWidth="1.2" fill="none" />

          {/* Nose bridge */}
          <path d="M 60 60 L 59.3 69.2 Q 60 70.6 61.8 69.5" stroke="#a77856" strokeWidth="1.05" fill="none" strokeLinecap="round" />

          {/* Classic neat 1947 mustache */}
          <path
            d="M 50 74.2 Q 55 72.1 60 73.5 Q 65 72.1 70 74.2"
            stroke="#221a16"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
          {/* Warm gentle smile */}
          <path
            d="M 52 78.8 Q 60 82.8 68 78.8"
            stroke="#82483d"
            strokeWidth="1.85"
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Hat Layer */}
      {hatStyle === 'taqiya_baladi' && (
        <g data-layer="hat-taqiya">
          <path
            d="M 38.5 48 Q 39 29 60 28 Q 81 29 81.5 48 Q 60 51 38.5 48 Z"
            fill="#f2ead9"
            stroke="#bda98c"
            strokeWidth="1.1"
          />
          <path
            d="M 40 43 Q 60 46 80 43"
            fill="none"
            stroke="#cbb89a"
            strokeWidth="1.1"
          />
        </g>
      )}

      {hatStyle === 'tarboosh_classic' && (
        <g data-layer="hat-tarboosh-classic">
          <path
            d="M 38.5 46 Q 60 49 81.5 46 L 76.5 18 Q 60 15.5 43.5 18 Z"
            fill="url(#p47Tarboosh)"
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
            stroke="#161414"
            strokeWidth="3.2"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M 41 42 L 39.5 49 M 41.5 42 L 42.5 49"
            stroke="#161414"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      )}

      {hatStyle === 'tarboosh_velvet' && (
        <g data-layer="hat-tarboosh-velvet">
          <path
            d="M 38 46 Q 60 49.5 82 46 L 77 15.5 Q 60 13 43 15.5 Z"
            fill="url(#p47Velvet)"
            stroke="#42080e"
            strokeWidth="1.2"
          />
          <path
            d="M 43 15.5 Q 60 18 77 15.5"
            fill="none"
            stroke="#4d0a10"
            strokeWidth="1.6"
          />
          {/* Velvet sheen highlight */}
          <line
            x1="48"
            y1="22"
            x2="51"
            y2="43"
            stroke="#d44d59"
            strokeWidth="2.1"
            strokeOpacity="0.42"
          />
          {/* Rich braided silk tassel */}
          <path
            d="M 47.5 16 Q 41.5 22 40.5 45"
            stroke="#141212"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="40.5" cy="46.5" r="2.2" fill="#141212" />
        </g>
      )}

      {/* Accessories Layer */}
      {hasMonocle && (
        <g data-layer="accessory-monocle">
          <circle
            cx="68.8"
            cy="61.5"
            r="6.6"
            fill="#e0f2fe"
            fillOpacity="0.18"
            stroke="#d8ae4e"
            strokeWidth="1.5"
          />
          <path
            d="M 75.2 64.5 Q 81 84 76 112"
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
