// Memory cleanup registry (Blob URL lifecycle) & Debounced Idle Scheduler
// Designed for long tablet study sessions and smooth 60fps/120fps stylus ink rendering.

type IdleWindow = Window & {
  requestIdleCallback?: (cb: (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

const blobRegistry = new Map<string, { scope: string; createdAt: number }>();
const MAX_MANAGED_BLOBS_PER_SCOPE = 80;

/**
 * Creates a Blob URL and registers it under an optional scope so it can be
 * automatically revoked when the scope/component unmounts or exceeds memory caps.
 */
export function createManagedObjectUrl(blob: Blob | MediaSource, scope = "global"): string {
  const url = URL.createObjectURL(blob);
  blobRegistry.set(url, { scope, createdAt: Date.now() });

  // Evict oldest Blob URLs within the same scope if usage grows unboundedly
  let count = 0;
  let oldestUrl: string | null = null;
  let oldestTime = Infinity;
  for (const [k, v] of blobRegistry.entries()) {
    if (v.scope !== scope) continue;
    count++;
    if (v.createdAt < oldestTime) {
      oldestTime = v.createdAt;
      oldestUrl = k;
    }
  }
  if (count > MAX_MANAGED_BLOBS_PER_SCOPE && oldestUrl) {
    revokeManagedObjectUrl(oldestUrl);
  }

  return url;
}

/**
 * Safely revokes a single Blob URL and removes it from the registry.
 */
export function revokeManagedObjectUrl(url: string | null | undefined): void {
  if (!url || !url.startsWith("blob:")) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ignore already-revoked or invalid URLs
  }
  blobRegistry.delete(url);
}

/**
 * Revokes all tracked Blob URLs associated with a specific component or feature scope.
 */
export function revokeBlobUrlsByScope(scope: string): void {
  const toRevoke: string[] = [];
  for (const [url, meta] of blobRegistry.entries()) {
    if (meta.scope === scope) toRevoke.push(url);
  }
  for (const url of toRevoke) {
    revokeManagedObjectUrl(url);
  }
}

/**
 * Schedule a callback during browser idle time with a safe timeout fallback.
 * Returns a cancel function.
 */
export function runWhenIdle(task: () => void, timeoutMs = 1500): () => void {
  if (typeof window === "undefined") {
    task();
    return () => {};
  }

  const w = window as IdleWindow;
  if (typeof w.requestIdleCallback === "function") {
    const handle = w.requestIdleCallback(() => task(), { timeout: timeoutMs });
    return () => {
      if (typeof w.cancelIdleCallback === "function") {
        w.cancelIdleCallback(handle);
      }
    };
  }

  const timer = setTimeout(task, Math.min(200, Math.max(16, Math.round(timeoutMs / 8))));
  return () => clearTimeout(timer);
}

export interface IdleSchedulerOptions {
  /** Debounce window before requesting an idle callback (ms). Default: 600ms. */
  debounceMs?: number;
  /** Maximum idle wait timeout before running anyway (ms). Default: 1800ms. */
  idleTimeoutMs?: number;
}

export interface IdleScheduler {
  /** Debounce and schedule task for the next idle frame. */
  schedule: () => void;
  /** Cancel any pending debounce timer or idle callback. */
  cancel: () => void;
  /** Run immediately if pending, bypassing debounce and idle wait. */
  flush: () => void;
}

/**
 * Creates a debounced idle scheduler so background tasks (e.g., IndexedDB writes,
 * storage scans) never interrupt fast stylus drawing or scrolling frames.
 */
export function createIdleScheduler(
  task: () => void,
  options: IdleSchedulerOptions = {}
): IdleScheduler {
  const debounceMs = options.debounceMs ?? 600;
  const idleTimeoutMs = options.idleTimeoutMs ?? 1800;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let cancelIdle: (() => void) | null = null;
  let pending = false;

  const cancel = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (cancelIdle) {
      cancelIdle();
      cancelIdle = null;
    }
    pending = false;
  };

  const execute = () => {
    debounceTimer = null;
    cancelIdle = null;
    if (!pending) return;
    pending = false;
    task();
  };

  const schedule = () => {
    pending = true;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (cancelIdle) {
      cancelIdle();
      cancelIdle = null;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      cancelIdle = runWhenIdle(execute, idleTimeoutMs);
    }, debounceMs);
  };

  const flush = () => {
    if (!pending) return;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (cancelIdle) {
      cancelIdle();
      cancelIdle = null;
    }
    execute();
  };

  return { schedule, cancel, flush };
}
