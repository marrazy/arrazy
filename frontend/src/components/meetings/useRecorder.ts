// The recorder the page talks to. Phase 1: a stand-in that only counts time and moves the sound
// meter. Phase 2 swaps the inside for MediaRecorder with chunk uploads; the shape stays the same.
import { useCallback, useEffect, useRef, useState } from "react";

export type Source = "mic" | "mic+tab";

export type RecorderState = {
  status: "idle" | "starting" | "recording" | "paused" | "stopping";
  elapsedMs: number;
  level: number; // 0 to 1, how loud the microphone is right now
  savedPieces: number; // audio pieces the server has
  pendingPieces: number; // audio pieces still waiting to upload
  error: string | null;
};

const IDLE: RecorderState = { status: "idle", elapsedMs: 0, level: 0, savedPieces: 0, pendingPieces: 0, error: null };

// Capturing a tab's sound only works in Chrome and Edge on a computer
export function canCaptureTab(): boolean {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) return false;
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return !mobile && /Chrome\/|Edg\//.test(ua);
}

export function useRecorder() {
  const [state, setState] = useState<RecorderState>(IDLE);
  const latest = useRef(state);
  latest.current = state;
  const timer = useRef<number | undefined>(undefined);
  const lastTick = useRef(0);

  const tick = useCallback(() => {
    const now = performance.now();
    const step = now - lastTick.current;
    lastTick.current = now;
    setState((s) => {
      if (s.status !== "recording") return s;
      const elapsedMs = s.elapsedMs + step;
      const pieces = Math.floor(elapsedMs / 30000); // a piece every 30 seconds, like phase 2
      const target = Math.random() < 0.25 ? 0.05 : 0.25 + Math.random() * 0.6;
      return { ...s, elapsedMs, level: s.level * 0.6 + target * 0.4, savedPieces: pieces };
    });
  }, []);

  const start = useCallback(async (_meetingId: string, _source: Source): Promise<boolean> => {
    setState({ ...IDLE, status: "starting" });
    await new Promise((r) => setTimeout(r, 300)); // where the browser asks for the microphone
    lastTick.current = performance.now();
    setState({ ...IDLE, status: "recording" });
    timer.current = window.setInterval(tick, 120);
    return true;
  }, [tick]);

  const pause = useCallback(() => setState((s) => ({ ...s, status: "paused", level: 0 })), []);
  const resume = useCallback(() => {
    lastTick.current = performance.now();
    setState((s) => ({ ...s, status: "recording" }));
  }, []);

  const stop = useCallback(async (): Promise<number> => {
    window.clearInterval(timer.current);
    const elapsed = latest.current.elapsedMs;
    setState((s) => ({ ...s, status: "stopping", level: 0 }));
    await new Promise((r) => setTimeout(r, 400)); // where the last piece is uploaded
    setState(IDLE);
    return elapsed;
  }, []);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const active = state.status !== "idle";
  // Warn before leaving the page while recording, so a meeting is not lost by accident
  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  return { state, active, start, pause, resume, stop };
}
