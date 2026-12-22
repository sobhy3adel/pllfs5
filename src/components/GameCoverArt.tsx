import { useEffect, useState } from 'react';
import type { GameType } from '../shared/types.ts';
import { DEFAULT_GAME_COVERS } from '../constants.ts';

interface GameCoverArtProps {
  gameType: GameType;
  customUrl?: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

/**
 * Renders a game's cover artwork:
 *  - Admin Cloudinary URL override (if set)
 *  - Built-in generated 16:9 key art (if available)
 *  - High-contrast crafted SVG/CSS key art for Tug of War & Knowledge Race (or on image error)
 */
export function GameCoverArt({
  gameType,
  customUrl,
  alt,
  className = '',
  priority = false,
}: GameCoverArtProps) {
  const resolvedUrl = (customUrl && customUrl.trim()) || DEFAULT_GAME_COVERS[gameType] || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgError) {
    return (
      <img
        src={resolvedUrl}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`h-full w-full object-cover object-center ${className}`}
      />
    );
  }

  // Crafted high-contrast key art for Tug of War
  if (gameType === 'tug') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0b101d] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_55%,rgba(0,112,209,0.58),transparent_52%),radial-gradient(circle_at_82%_45%,rgba(239,68,68,0.55),transparent_52%),linear-gradient(135deg,#071326_0%,#0e1628_50%,#220b12_100%)]" />
        {/* Dramatic diagonal stadium floodlights */}
        <div className="absolute -left-10 top-0 h-full w-1/2 -skew-x-12 bg-gradient-to-b from-sky-400/20 via-transparent to-transparent" />
        <div className="absolute -right-10 top-0 h-full w-1/2 skew-x-12 bg-gradient-to-b from-rose-400/20 via-transparent to-transparent" />
        {/* Arena SVG */}
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="tugRope" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="48%" stopColor="#f8fafc" />
              <stop offset="52%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#fb7185" />
            </linearGradient>
            <filter id="tugGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Perspective floor grid */}
          <line x1="320" y1="90" x2="320" y2="360" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeDasharray="10 8" />
          <ellipse cx="320" cy="285" rx="280" ry="44" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
          {/* Tension sparks */}
          <circle cx="320" cy="182" r="56" fill="rgba(251,191,36,0.12)" />
          {/* Glowing braided rope */}
          <path
            d="M 20 184 Q 170 198 320 182 Q 470 166 620 180"
            fill="none"
            stroke="url(#tugRope)"
            strokeWidth="12"
            strokeLinecap="round"
            filter="url(#tugGlow)"
          />
          <path
            d="M 20 184 Q 170 198 320 182 Q 470 166 620 180"
            fill="none"
            stroke="rgba(15,23,42,0.45)"
            strokeWidth="3"
            strokeDasharray="10 12"
          />
          {/* Left Blue Anchor Node */}
          <g filter="url(#tugGlow)">
            <circle cx="155" cy="189" r="34" fill="#0070d1" stroke="#e0f2fe" strokeWidth="4" />
            <path d="M163 176 L144 189 L163 202" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {/* Right Red Anchor Node */}
          <g filter="url(#tugGlow)">
            <circle cx="485" cy="175" r="34" fill="#e11d48" stroke="#ffe4e6" strokeWidth="4" />
            <path d="M477 162 L496 175 L477 188" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {/* Center Golden Flag Knot */}
          <g filter="url(#tugGlow)">
            <polygon points="320,182 320,256 296,240 320,224" fill="#fbbf24" />
            <circle cx="320" cy="182" r="14" fill="#fde047" stroke="#ffffff" strokeWidth="3.5" />
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#05080f]/80 via-transparent to-black/20" />
      </div>
    );
  }

  // Crafted high-contrast key art for Knowledge Race
  if (gameType === 'race') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#090d1a] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_28%,rgba(168,85,247,0.42),transparent_60%),radial-gradient(circle_at_15%_80%,rgba(14,165,233,0.45),transparent_50%),radial-gradient(circle_at_85%_80%,rgba(244,63,94,0.42),transparent_50%),linear-gradient(180deg,#090d1b_0%,#0f1428_55%,#05070e_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="laneBlue" x1="0" y1="1" x2="0.4" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="rgba(56,189,248,0)" />
            </linearGradient>
            <linearGradient id="laneRed" x1="0" y1="1" x2="-0.4" y2="0">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="rgba(251,113,133,0)" />
            </linearGradient>
            <filter id="raceGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Horizon sunburst */}
          <circle cx="320" cy="118" r="76" fill="rgba(192,132,252,0.18)" />
          {/* Checkered horizon gate */}
          <g opacity="0.55">
            {Array.from({ length: 12 }).map((_, idx) => (
              <rect
                key={idx}
                x={200 + idx * 20}
                y={110 + (idx % 2) * 8}
                width="20"
                height="8"
                fill={idx % 2 === 0 ? '#ffffff' : '#0f172a'}
              />
            ))}
          </g>
          {/* Asphalt perspective track */}
          <polygon points="210,126 430,126 640,360 0,360" fill="rgba(15,23,42,0.72)" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
          {/* Lane dividers */}
          <line x1="320" y1="126" x2="320" y2="360" stroke="rgba(255,255,255,0.4)" strokeWidth="3" strokeDasharray="16 14" />
          {/* Speed light streaks */}
          <g filter="url(#raceGlow)">
            <polygon points="258,195 280,195 190,360 112,360" fill="url(#laneBlue)" opacity="0.72" />
            <polygon points="360,195 382,195 528,360 450,360" fill="url(#laneRed)" opacity="0.72" />
            {/* Sleek neon racer silhouettes */}
            <path d="M 192 272 L 244 218 L 280 222 L 248 278 Z" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="2.5" />
            <circle cx="206" cy="272" r="7" fill="#7dd3fc" />
            <circle cx="236" cy="275" r="7" fill="#7dd3fc" />
            <path d="M 448 272 L 396 218 L 360 222 L 392 278 Z" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="2.5" />
            <circle cx="434" cy="272" r="7" fill="#fda4af" />
            <circle cx="404" cy="275" r="7" fill="#fda4af" />
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#05080f]/82 via-transparent to-black/15" />
      </div>
    );
  }

  // Crafted high-contrast key art for Quiz Race
  if (gameType === 'quizrace') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#071124] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_30%,rgba(56,189,248,0.52),transparent_55%),radial-gradient(circle_at_80%_70%,rgba(250,204,21,0.34),transparent_52%),linear-gradient(135deg,#071329_0%,#0b1a3b_55%,#060c1a_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="qrBolt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
            <filter id="qrGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Speed lines */}
          <g stroke="rgba(125,211,252,0.22)" strokeWidth="3" strokeLinecap="round">
            <line x1="40" y1="90" x2="210" y2="90" />
            <line x1="10" y1="145" x2="175" y2="145" />
            <line x1="440" y1="215" x2="625" y2="215" />
            <line x1="410" y1="270" x2="590" y2="270" />
          </g>
          {/* Racing progress bars */}
          <g opacity="0.9">
            <rect x="82" y="238" width="230" height="22" rx="11" fill="rgba(255,255,255,0.08)" />
            <rect x="82" y="238" width="196" height="22" rx="11" fill="#38bdf8" />
            <rect x="82" y="274" width="230" height="22" rx="11" fill="rgba(255,255,255,0.08)" />
            <rect x="82" y="274" width="144" height="22" rx="11" fill="#fb7185" />
          </g>
          {/* Hero lightning bolt */}
          <g filter="url(#qrGlow)">
            <polygon
              points="356,42 252,188 326,188 286,318 424,154 342,154"
              fill="url(#qrBolt)"
              stroke="#fefce8"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </g>
          {/* Finish checkered crest */}
          <g transform="translate(462 72)" opacity="0.88">
            <rect x="0" y="0" width="22" height="22" fill="#ffffff" />
            <rect x="22" y="0" width="22" height="22" fill="#0f172a" />
            <rect x="44" y="0" width="22" height="22" fill="#ffffff" />
            <rect x="0" y="22" width="22" height="22" fill="#0f172a" />
            <rect x="22" y="22" width="22" height="22" fill="#ffffff" />
            <rect x="44" y="22" width="22" height="22" fill="#0f172a" />
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#05080f]/80 via-transparent to-black/15" />
      </div>
    );
  }

  // Crafted high-contrast key art for Who Wants to Be a Millionaire
  if (gameType === 'millionaire') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0a0820] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(245,158,11,0.44),transparent_48%),radial-gradient(circle_at_50%_15%,rgba(99,102,241,0.5),transparent_58%),linear-gradient(180deg,#0f0c2e_0%,#09081c_65%,#050410_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="milGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <filter id="milGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Spotlights */}
          <polygon points="90,0 185,0 320,360 220,360" fill="rgba(129,140,248,0.12)" />
          <polygon points="550,0 455,0 320,360 420,360" fill="rgba(251,191,36,0.1)" />
          {/* Concentric quiz-show rings */}
          <circle cx="320" cy="180" r="134" fill="none" stroke="rgba(251,191,36,0.22)" strokeWidth="2" />
          <circle cx="320" cy="180" r="106" fill="none" stroke="rgba(129,140,248,0.45)" strokeWidth="4" strokeDasharray="18 10" />
          {/* Ladder glow bars */}
          <g fill="rgba(251,191,36,0.42)">
            <rect x="492" y="256" width="84" height="10" rx="5" />
            <rect x="502" y="232" width="74" height="10" rx="5" opacity="0.72" />
            <rect x="512" y="208" width="64" height="10" rx="5" opacity="0.6" />
            <rect x="522" y="184" width="54" height="10" rx="5" fill="#fde047" />
            <rect x="532" y="160" width="44" height="10" rx="5" opacity="0.55" />
            <rect x="542" y="136" width="34" height="10" rx="5" opacity="0.45" />
          </g>
          {/* Gold medallion */}
          <g filter="url(#milGlow)">
            <circle cx="320" cy="180" r="76" fill="#0d0b29" stroke="url(#milGold)" strokeWidth="10" />
            <circle cx="320" cy="180" r="61" fill="none" stroke="rgba(254,240,138,0.45)" strokeWidth="2" />
            <text
              x="320"
              y="207"
              textAnchor="middle"
              fill="url(#milGold)"
              fontSize="86"
              fontWeight="900"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              $
            </text>
          </g>
          {/* Lifeline pills motif */}
          <g transform="translate(56 122)">
            <rect x="0" y="0" width="88" height="30" rx="15" fill="rgba(30,27,75,0.9)" stroke="#fbbf24" strokeWidth="2" />
            <text x="44" y="20" textAnchor="middle" fill="#fef08a" fontSize="13" fontWeight="800">50:50</text>
            <rect x="0" y="42" width="88" height="30" rx="15" fill="rgba(30,27,75,0.9)" stroke="#818cf8" strokeWidth="2" />
            <text x="44" y="62" textAnchor="middle" fill="#c7d2fe" fontSize="12" fontWeight="800">POLL</text>
            <rect x="0" y="84" width="88" height="30" rx="15" fill="rgba(30,27,75,0.9)" stroke="#38bdf8" strokeWidth="2" />
            <text x="44" y="104" textAnchor="middle" fill="#bae6fd" fontSize="12" fontWeight="800">2ND TRY</text>
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#050410]/82 via-transparent to-black/15" />
      </div>
    );
  }

  // Crafted high-contrast key art for Survival
  if (gameType === 'survival') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#16070d] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(244,63,94,0.52),transparent_52%),radial-gradient(circle_at_15%_85%,rgba(234,88,12,0.34),transparent_48%),linear-gradient(160deg,#1f0811_0%,#11050b_60%,#070306_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="survHeart" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="45%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
            <filter id="survGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="10" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Pulse ECG line */}
          <path
            d="M 0 212 L 152 212 L 184 152 L 222 252 L 258 190 L 382 190 L 414 140 L 448 242 L 478 212 L 640 212"
            fill="none"
            stroke="rgba(251,113,133,0.48)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Floating embers */}
          <g fill="#fb923c" opacity="0.65">
            <circle cx="142" cy="96" r="5" />
            <circle cx="496" cy="84" r="4" />
            <circle cx="456" cy="274" r="6" />
            <circle cx="188" cy="288" r="4" />
            <circle cx="540" cy="148" r="3" />
          </g>
          {/* Center glowing shield heart */}
          <g filter="url(#survGlow)">
            <path
              d="M320 278 C320 278 206 208 206 130 C206 90 238 66 274 66 C296 66 312 78 320 96 C328 78 344 66 366 66 C402 66 434 90 434 130 C434 208 320 278 320 278 Z"
              fill="url(#survHeart)"
              stroke="#ffe4e6"
              strokeWidth="5"
            />
          </g>
          {/* Inner glossy reflection */}
          <path d="M236 122 C240 96 262 86 278 88" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="7" strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#080205]/85 via-transparent to-black/15" />
      </div>
    );
  }

  // Crafted high-contrast key art for Double or Nothing
  if (gameType === 'double') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0e0c1f] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_24%_45%,rgba(244,63,94,0.48),transparent_52%),radial-gradient(circle_at_76%_55%,rgba(16,185,129,0.42),transparent_52%),linear-gradient(125deg,#1e0b1a_0%,#11102a_50%,#071b18_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <filter id="dblGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Diagonal split clash beam */}
          <line x1="358" y1="0" x2="282" y2="360" stroke="rgba(255,255,255,0.3)" strokeWidth="4" />
          {/* Left Risk Card */}
          <g filter="url(#dblGlow)" transform="rotate(-7 205 180)">
            <rect x="115" y="92" width="182" height="176" rx="28" fill="rgba(136,19,55,0.72)" stroke="#fb7185" strokeWidth="5" />
            <text x="206" y="182" textAnchor="middle" fill="#fff1f2" fontSize="64" fontWeight="900">×2</text>
            <text x="206" y="226" textAnchor="middle" fill="#fda4af" fontSize="22" fontWeight="800">+6 / −3</text>
          </g>
          {/* Right Safe Shield Card */}
          <g filter="url(#dblGlow)" transform="rotate(7 435 180)">
            <rect x="343" y="92" width="182" height="176" rx="28" fill="rgba(6,78,59,0.72)" stroke="#34d399" strokeWidth="5" />
            <text x="434" y="182" textAnchor="middle" fill="#ecfdf5" fontSize="64" fontWeight="900">×1</text>
            <text x="434" y="226" textAnchor="middle" fill="#6ee7b7" fontSize="22" fontWeight="800">+3 / 0</text>
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#05060f]/80 via-transparent to-black/15" />
      </div>
    );
  }

  // Crafted high-contrast key art for Mystery Box
  if (gameType === 'mystery') {
    return (
      <div
        className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#120b24] ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(251,191,36,0.44),transparent_52%),radial-gradient(circle_at_18%_25%,rgba(168,85,247,0.46),transparent_52%),linear-gradient(155deg,#180e30_0%,#120b22_58%,#07050f_100%)]" />
        <svg viewBox="0 0 640 360" className="relative z-10 h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="mbGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <filter id="mbGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Ambient box grid behind hero */}
          <g opacity="0.52">
            {[0, 1, 2, 3].map((col) =>
              [0, 1, 2].map((row) => {
                if ((col === 1 || col === 2) && row === 1) return null;
                return (
                  <rect
                    key={`${col}_${row}`}
                    x={76 + col * 128}
                    y={56 + row * 92}
                    width="96"
                    height="68"
                    rx="14"
                    fill={col % 2 === row % 2 ? 'rgba(139,92,246,0.28)' : 'rgba(251,191,36,0.18)'}
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="2"
                  />
                );
              })
            )}
          </g>
          {/* Center glowing golden mystery box */}
          <g filter="url(#mbGlow)">
            <rect
              x="228"
              y="92"
              width="184"
              height="176"
              rx="30"
              fill="#1b1236"
              stroke="url(#mbGold)"
              strokeWidth="8"
            />
            <text
              x="320"
              y="220"
              textAnchor="middle"
              fill="url(#mbGold)"
              fontSize="126"
              fontWeight="900"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              ?
            </text>
          </g>
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-[#06040e]/82 via-transparent to-black/15" />
      </div>
    );
  }

  // Generic atmospheric fallback if any cover URL fails to load
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0b1630] via-[#070d1c] to-[#04070e] ${className}`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(0,112,209,0.45),transparent_55%),radial-gradient(circle_at_75%_75%,rgba(56,189,248,0.22),transparent_55%)]" />
      <span className="relative z-10 font-display text-lg font-bold tracking-tight text-white/85">
        {alt}
      </span>
    </div>
  );
}
