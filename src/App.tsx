/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import { Loader } from "./components/Loader";
import { Hud, type HudHandle } from "./components/Hud";
import { GymAudio } from "./lib/audio";
import { getActiveStop, type StopId } from "./lib/liftLogic";
import { GymExperience } from "./three/GymExperience";

declare global {
  interface Window {
    __orugallu?: {
      jumpTo: (progress: number) => void;
      getFps: () => number;
      getProgress: () => number;
      isReady: () => boolean;
    };
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<HudHandle | null>(null);
  const experienceRef = useRef<GymExperience | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const audioRef = useRef<GymAudio | null>(null);
  const lastStopRef = useRef<StopId>("door");
  const fpsRef = useRef<number>(60);
  const progressRef = useRef<number>(0);
  const readyRef = useRef<boolean>(false);

  const [loadProgress, setLoadProgress] = useState(0);
  const [ready, setReady] = useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("autostart") === "1";
    }
    return false;
  });
  const [soundOn, setSoundOn] = useState(false);
  const [activeStop, setActiveStop] = useState<StopId>("door");

  const applyProgress = useCallback((p: number) => {
    const clamped = Math.max(0, Math.min(1, p));
    progressRef.current = clamped;
    experienceRef.current?.setProgress(clamped);
    // Update beat layers, progress bar, and weight telemetry directly via refs (0 React re-renders!)
    hudRef.current?.updateScroll(clamped, readyRef.current);

    const nextStop = getActiveStop(clamped);
    if (nextStop !== lastStopRef.current) {
      lastStopRef.current = nextStop;
      setActiveStop(nextStop);
      if (audioRef.current?.isEnabled()) {
        audioRef.current.playClink(nextStop === "lift" ? 0.95 : 0.45);
      }
    }
  }, []);

  const jumpToProgress = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(1, target));
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.round(maxScroll * clamped);
      if (lenisRef.current) {
        // Let Lenis animate smoothly so scroll, camera, and text stay locked together
        lenisRef.current.scrollTo(y, { duration: 0.9 });
      } else {
        window.scrollTo({ top: y, behavior: "auto" });
        applyProgress(clamped);
      }
    },
    [applyProgress],
  );

  const handleToggleSound = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = new GymAudio();
    }
    const next = await audioRef.current.setEnabled(!soundOn);
    setSoundOn(next);
  }, [soundOn]);

  const handleCtaPress = useCallback(() => {
    if (audioRef.current?.isEnabled()) {
      audioRef.current.playClink(0.8);
    }
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const exp = new GymExperience(container, {
      onLoadProgress: (pct) => setLoadProgress(pct),
      onReady: () => {
        readyRef.current = true;
        setLoadProgress(100);
        setReady(true);
        hudRef.current?.updateScroll(progressRef.current, true);
        document.body.dataset.ready = "true";
        if (audioRef.current?.isEnabled()) {
          audioRef.current.playClink(0.85);
        }
      },
      onFpsSample: (fps) => {
        fpsRef.current = fps;
        document.body.dataset.fps = String(fps);
      },
    });
    experienceRef.current = exp;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: Lenis | null = null;
    let rafId = 0;

    if (!reducedMotion) {
      lenis = new Lenis({
        duration: 0.95,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.35,
      });
      lenisRef.current = lenis;
      lenis.on("scroll", (e: { progress: number }) => {
        applyProgress(e.progress);
      });

      const onRaf = (time: number) => {
        lenis?.raf(time);
        rafId = requestAnimationFrame(onRaf);
      };
      rafId = requestAnimationFrame(onRaf);
    }

    // Native scroll fallback only when Lenis is disabled (e.g. reduced motion)
    const onNativeScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      applyProgress(window.scrollY / maxScroll);
    };
    if (!lenis) {
      window.addEventListener("scroll", onNativeScroll, { passive: true });
    }

    // Sync initial state on mount
    hudRef.current?.updateScroll(0, readyRef.current);

    // Programmatic inspection handle for deterministic verification
    window.__orugallu = {
      jumpTo: (p: number) => {
        const clamped = Math.max(0, Math.min(1, p));
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.round(maxScroll * clamped);
        if (lenis) {
          lenis.scrollTo(y, { immediate: true });
        } else {
          window.scrollTo({ top: y, behavior: "auto" });
        }
        exp.snapToProgress(clamped);
        applyProgress(clamped);
      },
      getFps: () => fpsRef.current,
      getProgress: () => progressRef.current,
      isReady: () => document.body.dataset.ready === "true",
    };

    return () => {
      delete window.__orugallu;
      cancelAnimationFrame(rafId);
      if (!lenis) {
        window.removeEventListener("scroll", onNativeScroll);
      }
      lenis?.destroy();
      lenisRef.current = null;
      exp.dispose();
      experienceRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, [applyProgress]);

  return (
    <div className="relative bg-[#0B0B0C] text-[#F2F0EB]">
      {/* Isolated fixed WebGL viewport container */}
      <div
        ref={mountRef}
        data-testid="gym-canvas-container"
        className="fixed inset-0 z-0 h-[100dvh] w-full overflow-hidden bg-[#0B0B0C]"
      />

      {/* Semantic editorial HUD (zero per-pixel React re-renders) */}
      <Hud
        ref={hudRef}
        activeStop={activeStop}
        soundOn={soundOn}
        onToggleSound={handleToggleSound}
        onJumpToStop={jumpToProgress}
        onCtaPress={handleCtaPress}
        ready={ready}
      />

      {/* Real-progress barbell loading overlay */}
      <Loader progress={loadProgress} ready={ready} />

      {/* Tall scroll rail driving the single continuous lift */}
      <div ref={trackRef} className="relative z-0 h-[760vh] w-full pointer-events-none" aria-hidden="true" />
    </div>
  );
}
