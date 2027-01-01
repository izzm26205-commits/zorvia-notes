// Temporary forensic diagnostic logger for Phase 3 investigation.
// Strictly inactive unless `window.__ZORVIA_INK_DEBUG__ === true`.

export interface InkDiagEntry {
  t: number;
  kind:
    | "down"
    | "move"
    | "coalesced"
    | "predicted"
    | "up"
    | "cancel"
    | "leave"
    | "lostcapture"
    | "finalize"
    | "cancel-draw"
    | "resize"
    | "live-replay"
    | "spike-reject"
    | "ignored-down";
  strokeId?: string | null;
  pointerId?: number;
  pointerType?: string;
  buttons?: number;
  clientX?: number;
  clientY?: number;
  worldX?: number;
  worldY?: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  pointIndex?: number;
  screenJump?: number;
  worldJump?: number;
  captured?: boolean;
  rectLeft?: number;
  rectTop?: number;
  rectW?: number;
  rectH?: number;
  zoom?: number;
  panX?: number;
  panY?: number;
  dpr?: number;
  liveMatrix?: string;
  note?: string;
}

declare global {
  interface Window {
    __ZORVIA_INK_DEBUG__?: boolean;
    __ZORVIA_INK_LOGS__?: InkDiagEntry[];
  }
}

export function isInkDiagEnabled(): boolean {
  return typeof window !== "undefined" && window.__ZORVIA_INK_DEBUG__ === true;
}

export function logInkDiag(entry: Omit<InkDiagEntry, "t">): void {
  if (!isInkDiagEnabled()) return;
  if (!window.__ZORVIA_INK_LOGS__) {
    window.__ZORVIA_INK_LOGS__ = [];
  }
  const logs = window.__ZORVIA_INK_LOGS__;
  if (logs.length >= 20000) {
    logs.shift();
  }
  logs.push({ t: performance.now(), ...entry });
}
