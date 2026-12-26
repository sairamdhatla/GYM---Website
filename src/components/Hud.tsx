import { forwardRef, useImperativeHandle, useRef } from "react";
import { ArrowRight, Mail, Phone, Volume2, VolumeX } from "lucide-react";
import { COPY, getWhatsAppUrl, SITE_CONFIG } from "../config";
import { ThoranamLogo } from "./ThoranamLogo";
import {
  BAR_CONSTANTS,
  getBeatVisibilities,
  getLoadedKg,
  STOP_ANCHORS,
  type BeatVisibility,
  type StopId,
} from "../lib/liftLogic";

export interface HudHandle {
  updateScroll: (progress: number, ready: boolean) => void;
}

interface HudProps {
  activeStop: StopId;
  soundOn: boolean;
  onToggleSound: () => void;
  onJumpToStop: (t: number) => void;
  onCtaPress: () => void;
  ready: boolean;
}

const BEAT_KEYS: ReadonlyArray<keyof BeatVisibility> = [
  "door",
  "steel",
  "program0",
  "program1",
  "program2",
  "howAndTimings",
  "fire",
  "lift",
];

function RevealLine({
  visible = false,
  delayMs = 0,
  className = "",
  children,
}: {
  visible?: boolean;
  delayMs?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className="line-clip">
      <span
        className={`line-inner ${className}`}
        data-visible={visible ? "true" : "false"}
        data-reveal-line="true"
        style={{ transitionDelay: `${delayMs}ms` }}
      >
        {children}
      </span>
    </span>
  );
}

/**
 * Editorial HUD engineered for zero React re-renders during scroll.
 * Scroll updates mutate GPU-composited transforms, opacity, and telemetry text
 * directly through refs so 60–120 Hz scrolling stays completely silky.
 */
export const Hud = forwardRef<HudHandle, HudProps>(function Hud(
  { activeStop, soundOn, onToggleSound, onJumpToStop, onCtaPress, ready },
  ref,
) {
  const whatsappUrl = getWhatsAppUrl();

  const beatRefs = useRef<Partial<Record<keyof BeatVisibility, HTMLDivElement | null>>>({});
  const lineCacheRef = useRef<Partial<Record<keyof BeatVisibility, boolean>>>({});
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const kgValueRef = useRef<HTMLSpanElement | null>(null);
  const statusLabelRef = useRef<HTMLSpanElement | null>(null);
  const loadPctRef = useRef<HTMLSpanElement | null>(null);
  const lastKgRef = useRef<number>(20);
  const lastStatusRef = useRef<string>("EMPTY BAR");
  const lastPctRef = useRef<number>(0);

  useImperativeHandle(ref, () => ({
    updateScroll(progress: number, isReady: boolean) {
      const clamped = Math.max(0, Math.min(1, progress));
      const beats = getBeatVisibilities(clamped);

      for (const key of BEAT_KEYS) {
        const el = beatRefs.current[key];
        if (!el) continue;
        const vis = beats[key];
        el.style.opacity = vis.toFixed(3);
        el.style.transform = `translate3d(0, ${((1 - vis) * 16).toFixed(2)}px, 0)`;
        el.style.pointerEvents = vis > 0.38 ? "auto" : "none";
        el.setAttribute("aria-hidden", vis < 0.08 ? "true" : "false");

        const lineShouldShow = key === "door" ? isReady && vis > 0.2 : vis > 0.24;
        if (lineCacheRef.current[key] !== lineShouldShow) {
          lineCacheRef.current[key] = lineShouldShow;
          const lines = el.querySelectorAll<HTMLElement>("[data-reveal-line='true']");
          lines.forEach((line) => {
            line.dataset.visible = lineShouldShow ? "true" : "false";
          });
        }
      }

      const loadedKg = getLoadedKg(clamped);
      const loadRatio =
        (loadedKg - BAR_CONSTANTS.emptyBarKg) /
        (BAR_CONSTANTS.maxKg - BAR_CONSTANTS.emptyBarKg);
      const pct = Math.round(loadRatio * 100);

      if (progressBarRef.current) {
        const scale = Math.max(0.02, Math.min(1, clamped > 0 ? clamped : loadRatio));
        progressBarRef.current.style.transform = `scaleX(${scale.toFixed(4)})`;
      }

      if (kgValueRef.current && loadedKg !== lastKgRef.current) {
        lastKgRef.current = loadedKg;
        kgValueRef.current.textContent = `${loadedKg} KG`;
      }

      const statusText =
        loadedKg <= BAR_CONSTANTS.emptyBarKg
          ? "EMPTY BAR"
          : loadedKg >= BAR_CONSTANTS.maxKg
            ? "LOAD: MAX"
            : "TOTAL WEIGHT";
      if (statusLabelRef.current && statusText !== lastStatusRef.current) {
        lastStatusRef.current = statusText;
        statusLabelRef.current.textContent = statusText;
      }

      if (loadPctRef.current && pct !== lastPctRef.current) {
        lastPctRef.current = pct;
        loadPctRef.current.textContent = pct >= 100 ? "LOCKED" : `${pct}%`;
      }
    },
  }));

  const isLiftStop = activeStop === "lift";
  const activeAnchor = STOP_ANCHORS.find((s) => s.id === activeStop) ?? STOP_ANCHORS[0];

  const beatBaseClass =
    "beat-layer fixed left-6 right-6 z-20 max-w-[350px] sm:left-10 sm:right-auto sm:max-w-[590px] md:left-14 lg:left-20 bottom-28 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2";

  return (
    <>
      {/* Directional matte scrims keep bone copy > 7:1 legible without backdrop-filter */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-0 z-10 hidden w-[58vw] sm:block"
        style={{
          background:
            "linear-gradient(90deg, rgba(11,11,12,0.88) 0%, rgba(11,11,12,0.56) 50%, rgba(11,11,12,0) 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[56vh] sm:h-[26vh]"
        style={{
          background:
            "linear-gradient(0deg, rgba(11,11,12,0.92) 0%, rgba(11,11,12,0.62) 48%, rgba(11,11,12,0) 100%)",
        }}
      />

      {/* Top Bar: clean wordmark + Sound toggle + single reachable primary CTA (hides during Stop 5 so only one CTA appears) */}
      <header
        className={`fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-10 sm:py-6 md:px-14 lg:px-20 transition-opacity duration-500 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      >
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onJumpToStop(0);
          }}
          className="focus-ring inline-flex items-center gap-2 font-display text-[14px] font-bold uppercase tracking-[-0.02em] text-[#F2F0EB] whitespace-nowrap shrink-0 sm:gap-3 sm:text-[18px]"
        >
          <ThoranamLogo className="h-6 w-auto shrink-0 text-[#F2F0EB] sm:h-7" />
          <span>{SITE_CONFIG.brand}</span>
        </a>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Mute gym sound" : "Enable gym sound"}
            className="focus-ring flex h-9 items-center gap-2 border border-[#F2F0EB]/20 bg-[#0B0B0C]/85 px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F2F0EB] transition-colors hover:border-[#F2F0EB]/55 whitespace-nowrap shrink-0 sm:h-10 sm:px-3"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-[#CCF019]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#8A8F98]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{soundOn ? "Sound on" : "Sound off"}</span>
          </button>

          {/* Header CTA unmounts from flow on Stop 5 so there is strictly one dominant CTA and flush-right Sound toggle */}
          {!isLiftStop && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onCtaPress}
              className="btn-weighted inline-flex h-9 items-center gap-1.5 bg-[#CCF019] px-3 text-[10px] font-bold uppercase tracking-[0.04em] text-[#0B0B0C] whitespace-nowrap shrink-0 sm:h-11 sm:gap-2 sm:px-5 sm:text-[12px]"
            >
              <span className="sm:hidden">BOOK TRIAL</span>
              <span className="hidden sm:inline">{SITE_CONFIG.ctaLabel}</span>
              <ArrowRight className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      {/* Editorial Beats — exact words, Grotesk typography paired with expressive italic Telugu accent */}
      <main id="top" className="relative z-20">
        {/* 01 — THE DOOR */}
        <div
          ref={(el) => {
            beatRefs.current.door = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 1, transform: "translate3d(0, 0px, 0)" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            01 / Warangal
          </p>
          <h1
            className="font-display text-[clamp(2.35rem,4.9vw,4.55rem)] font-bold leading-[1.0] tracking-[-0.03em] text-[#F2F0EB]"
            style={{ textWrap: "balance" }}
          >
            <RevealLine visible={ready} delayMs={60}>
              Healthy body anedi
            </RevealLine>
            <RevealLine visible={ready} delayMs={140}>
              oka investment.
            </RevealLine>
            <RevealLine
              visible={ready}
              delayMs={230}
              className="mt-1.5 font-bold tracking-[-0.03em] text-[#CCF019]"
            >
              Daaniki konchem
            </RevealLine>
            <RevealLine
              visible={ready}
              delayMs={310}
              className="font-bold tracking-[-0.03em] text-[#CCF019]"
            >
              time padutundi.
            </RevealLine>
          </h1>
          <p
            className="mt-5 max-w-[38ch] text-[15px] font-medium leading-relaxed text-[#E2E0DA] sm:mt-6 sm:text-[17px]"
            style={{ textWrap: "balance" }}
          >
            {COPY.subhead}
          </p>
        </div>

        {/* 02 — THE STEEL */}
        <div
          ref={(el) => {
            beatRefs.current.steel = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            02 / The Steel
          </p>
          <p className="font-display text-[clamp(2.1rem,4.1vw,3.65rem)] font-bold leading-[1.04] tracking-[-0.03em] text-[#F2F0EB]">
            <RevealLine delayMs={30}>No mirror selfies.</RevealLine>
            <RevealLine delayMs={110}>No shortcuts.</RevealLine>
            <RevealLine delayMs={190}>Just steel, a coach</RevealLine>
            <RevealLine delayMs={270}>and a plan.</RevealLine>
          </p>
        </div>

        {/* 03 — THE RACK (Programs one at a time, then How it starts + Timings) */}
        <div
          ref={(el) => {
            beatRefs.current.program0 = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            03 / Program 01
          </p>
          <h2 className="font-display text-[clamp(2.15rem,4.1vw,3.55rem)] font-bold leading-[1.02] tracking-[-0.03em] text-[#F2F0EB]">
            <RevealLine>Beginner Strength.</RevealLine>
          </h2>
          <p className="mt-4 max-w-[34ch] text-[16px] font-medium leading-relaxed text-[#E2E0DA] sm:text-[18px]">
            8 weeks. Learn the squat, the press and the deadlift, safely.
          </p>
        </div>

        <div
          ref={(el) => {
            beatRefs.current.program1 = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            03 / Program 02
          </p>
          <h2 className="font-display text-[clamp(2.15rem,4.1vw,3.55rem)] font-bold leading-[1.02] tracking-[-0.03em] text-[#F2F0EB]">
            <RevealLine>Powerlifting.</RevealLine>
          </h2>
          <p className="mt-4 max-w-[34ch] text-[16px] font-medium leading-relaxed text-[#E2E0DA] sm:text-[18px]">
            Three lifts. Get honestly strong at them.
          </p>
        </div>

        <div
          ref={(el) => {
            beatRefs.current.program2 = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            03 / Program 03
          </p>
          <h2 className="font-display text-[clamp(2.15rem,4.1vw,3.55rem)] font-bold leading-[1.02] tracking-[-0.03em] text-[#F2F0EB]">
            <RevealLine>Fat Loss with Weights.</RevealLine>
          </h2>
          <p className="mt-4 max-w-[34ch] text-[16px] font-medium leading-relaxed text-[#E2E0DA] sm:text-[18px]">
            Keep the muscle, lose the rest.
          </p>
        </div>

        <div
          ref={(el) => {
            beatRefs.current.howAndTimings = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            03 / How It Starts
          </p>
          <ol className="space-y-2.5 font-display text-[clamp(1.65rem,3.1vw,2.7rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#F2F0EB]">
            {COPY.howItStarts.map((step, i) => (
              <li key={step}>
                <RevealLine delayMs={i * 75}>{step}</RevealLine>
              </li>
            ))}
          </ol>
          <div className="mt-6 h-[1px] w-16 bg-[#F2F0EB]/30" aria-hidden="true" />
          <p className="mt-4 text-[15px] font-medium leading-relaxed text-[#E2E0DA] sm:text-[17px]">
            {COPY.timings}
          </p>
        </div>

        {/* 04 — THE FIRE */}
        <div
          ref={(el) => {
            beatRefs.current.fire = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            04 / The Fire
          </p>
          <h2 className="font-display text-[clamp(2.55rem,5vw,4.55rem)] font-bold leading-[0.98] tracking-[-0.03em] text-[#F2F0EB]">
            <RevealLine>{COPY.fire}</RevealLine>
          </h2>
        </div>

        {/* 05 — THE LIFT (Single dominant CTA + Contact section + exact footer line) */}
        <div
          ref={(el) => {
            beatRefs.current.lift = el;
          }}
          className={beatBaseClass}
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CCF019]">
            05 / 180 KG Racked
          </p>
          <h2 className="font-display text-[clamp(2.9rem,6vw,5.4rem)] font-bold leading-[0.96] tracking-[-0.035em] text-[#F2F0EB]">
            <RevealLine>{COPY.lift}</RevealLine>
          </h2>
          <div className="mt-6">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onCtaPress}
              className="btn-weighted inline-flex h-12 items-center gap-3 bg-[#CCF019] px-7 text-[13px] font-bold uppercase tracking-[0.04em] text-[#0B0B0C] whitespace-nowrap sm:h-14 sm:px-8 sm:text-[14px]"
            >
              <span>{SITE_CONFIG.ctaLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>
          </div>

          {/* Clean Contact Block */}
          <div className="mt-8 border-t border-[#F2F0EB]/18 pt-5 sm:mt-10 sm:pt-6">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#CCF019]">
              Contact
            </p>
            <div className="flex flex-col gap-2.5 text-[14px] font-medium text-[#F2F0EB] sm:text-[15px]">
              <a
                href={SITE_CONFIG.phoneHref}
                className="focus-ring inline-flex w-fit items-center gap-2.5 transition-colors hover:text-[#CCF019]"
              >
                <Phone className="h-4 w-4 shrink-0 text-[#CCF019]" aria-hidden="true" />
                <span className="tabular-nums">{SITE_CONFIG.phoneDisplay}</span>
              </a>
              <a
                href={`mailto:${SITE_CONFIG.email}`}
                className="focus-ring inline-flex w-fit items-center gap-2.5 transition-colors hover:text-[#CCF019]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[#CCF019]" aria-hidden="true" />
                <span className="break-all sm:break-normal">{SITE_CONFIG.email}</span>
              </a>
            </div>
          </div>

          <footer className="mt-6 flex items-center gap-3 text-[12px] font-medium tracking-[0.02em] text-[#A4A8B0] sm:mt-8">
            <ThoranamLogo className="h-5 w-auto shrink-0 text-[#F2F0EB]/80" />
            <span>{COPY.footer}</span>
          </footer>
        </div>
      </main>

      {/* Upgraded Bottom Phase Progression & Telemetry HUD */}
      <div
        className={`fixed inset-x-0 bottom-0 z-30 px-5 pb-4 sm:px-10 sm:pb-6 md:px-14 lg:px-20 transition-opacity duration-500 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="mb-3 flex items-end justify-between gap-4">
          <nav
            aria-label="Scroll stops"
            className="hidden items-center gap-6 sm:flex"
          >
            {STOP_ANCHORS.map((stop) => {
              const active = activeStop === stop.id;
              return (
                <button
                  key={stop.id}
                  type="button"
                  onClick={() => onJumpToStop(stop.t)}
                  className={`focus-ring flex items-baseline gap-2 text-[11px] uppercase tracking-[0.08em] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "font-bold text-[#F2F0EB]"
                      : "font-medium text-[#8A8F98] hover:text-[#F2F0EB]"
                  }`}
                >
                  <span className={active ? "text-[#CCF019] tabular-nums" : "text-[#636871] tabular-nums"}>
                    {stop.num}
                  </span>
                  <span>{stop.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact mobile numeric phase readout */}
          <div className="flex items-baseline gap-2 text-[11px] font-bold uppercase tracking-[0.08em] sm:hidden">
            <span className="tabular-nums text-[#CCF019]">{activeAnchor.num}</span>
            <span className="text-[#F2F0EB]">{activeAnchor.label}</span>
          </div>

          {/* Crisp Telemetry Readout */}
          <div
            className="flex items-center gap-3 tabular-nums whitespace-nowrap shrink-0"
            aria-live="off"
          >
            <span
              ref={statusLabelRef}
              className="hidden text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A8F98] sm:inline"
            >
              EMPTY BAR
            </span>
            <span
              ref={kgValueRef}
              data-testid="kg-readout"
              className="font-display text-[13px] font-bold tracking-[0.02em] text-[#F2F0EB] sm:text-[14px]"
            >
              20 KG
            </span>
            <span className="h-3 w-[1px] bg-[#F2F0EB]/25" aria-hidden="true" />
            <span
              ref={loadPctRef}
              className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#CCF019]"
            >
              0%
            </span>
          </div>
        </div>

        {/* Crisp #CCF019 linear progress bar (GPU scaleX transform) */}
        <div className="relative h-[2px] w-full bg-[#F2F0EB]/15" aria-hidden="true">
          <div
            ref={progressBarRef}
            className="h-full origin-left bg-[#CCF019]"
            style={{ transform: "scaleX(0.02)", willChange: "transform" }}
          />
        </div>
      </div>
    </>
  );
});
