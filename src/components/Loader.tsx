import { SITE_CONFIG } from "../config";
import { ThoranamLogo } from "./ThoranamLogo";

interface LoaderProps {
  progress: number;
  ready: boolean;
}

/**
 * Real-progress barbell preloader.
 * Four plates per side slide inward onto the bar as `progress` goes 0 -> 100.
 * Locks cleanly at 100% and fades directly into the #0B0B0C 3D scene (no white flash).
 */
export function Loader({ progress, ready }: LoaderProps) {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  // Thresholds at which each pair of plates snaps onto the bar
  const thresholds = [20, 44, 68, 90];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${SITE_CONFIG.brand}, ${pct} percent`}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0B0C] px-6 transition-opacity duration-700 ${
        ready ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="w-full max-w-[340px] sm:max-w-[420px]">
        <div className="mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ThoranamLogo className="h-7 w-auto shrink-0 text-[#F2F0EB]" />
            <span className="font-display text-2xl font-bold uppercase tracking-[-0.02em] text-[#F2F0EB]">
              {SITE_CONFIG.brand}
            </span>
          </div>
          <span className="tabular-nums text-sm font-semibold tracking-[0.04em] text-[#8A8F98]">
            {pct}
          </span>
        </div>

        {/* Minimal side-elevation Olympic bar loading plate by plate */}
        <svg
          viewBox="0 0 420 96"
          className="h-24 w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Shaft */}
          <rect x="26" y="45" width="368" height="6" fill="#8A8F98" />
          {/* Inner shoulders */}
          <rect x="118" y="40" width="8" height="16" fill="#C4C9D0" />
          <rect x="294" y="40" width="8" height="16" fill="#C4C9D0" />
          {/* Sleeves */}
          <rect x="26" y="43" width="92" height="10" fill="#5A5F68" />
          <rect x="302" y="43" width="92" height="10" fill="#5A5F68" />

          {/* 4 plates per side slide inward sequentially with real progress */}
          {thresholds.map((th, i) => {
            const loaded = pct >= th;
            const localT = Math.max(0, Math.min(1, (pct - (th - 18)) / 18));
            const height = i === 0 ? 74 : i === 1 ? 68 : i === 2 ? 62 : 56;
            const yTop = 48 - height / 2;
            const slide = (1 - localT) * 28;
            const leftX = 104 - i * 16 - slide;
            const rightX = 304 + i * 16 + slide;
            const fill = loaded ? "#F2F0EB" : "#32353B";

            return (
              <g key={th} style={{ opacity: Math.max(0.18, localT) }}>
                <rect x={leftX} y={yTop} width="11" height={height} rx="2" fill={fill} />
                <rect x={rightX} y={yTop} width="11" height={height} rx="2" fill={fill} />
              </g>
            );
          })}

          {/* Lock collars snap shut at 100% */}
          <rect
            x={pct >= 98 ? 44 : 26}
            y="38"
            width="9"
            height="20"
            rx="1.5"
            fill={pct >= 98 ? "#CCF019" : "#444850"}
          />
          <rect
            x={pct >= 98 ? 367 : 385}
            y="38"
            width="9"
            height="20"
            rx="1.5"
            fill={pct >= 98 ? "#CCF019" : "#444850"}
          />
        </svg>

        {/* Hairline lock indicator */}
        <div className="mt-6 h-[2px] w-full bg-[#24262B]">
          <div
            className="h-full origin-left bg-[#CCF019] transition-transform duration-150"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      </div>
    </div>
  );
}
