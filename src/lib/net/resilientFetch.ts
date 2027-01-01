export interface ResilientFetchOptions {
  /** Per-attempt timeout in milliseconds. Default: 12000ms. */
  timeoutMs?: number;
  /** Number of retries after the initial attempt (0 = no retry). Default: 1. */
  retries?: number;
  /** Base backoff delay in milliseconds between retries. Default: 350ms. */
  retryDelayMs?: number;
  /** Maximum backoff delay in milliseconds. Default: 2500ms. */
  maxRetryDelayMs?: number;
  /** HTTP status codes considered transient and safe to retry. */
  retryStatuses?: readonly number[];
  /** Custom predicate to decide if a response is acceptable (otherwise triggers retry/fallback). */
  validateResponse?: (res: Response) => boolean;
}

const DEFAULT_RETRY_STATUSES: readonly number[] = [408, 425, 429, 500, 502, 503, 504];

export function isClientOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && (err as { name?: string }).name === "AbortError");
}

function parseRetryAfterMs(headerVal: string | null, maxMs: number): number | null {
  if (!headerVal) return null;
  const trimmed = headerVal.trim();
  const asSeconds = Number(trimmed);
  if (Number.isFinite(asSeconds) && asSeconds >= 0) {
    return Math.min(maxMs, Math.round(asSeconds * 1000));
  }
  const asDate = Date.parse(trimmed);
  if (Number.isFinite(asDate)) {
    const delta = asDate - Date.now();
    if (delta > 0) return Math.min(maxMs, delta);
  }
  return null;
}

function waitWithSignal(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function combineSignals(
  timeoutMs: number,
  externalSignal?: AbortSignal | null
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const ctrl = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    if (!ctrl.signal.aborted) {
      ctrl.abort(externalSignal?.reason ?? new DOMException("Aborted", "AbortError"));
    }
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    if (!ctrl.signal.aborted) {
      ctrl.abort(new DOMException("Request timed out", "AbortError"));
    }
  }, Math.max(100, timeoutMs));

  return {
    signal: ctrl.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

/**
 * Perform a fetch request with timeout protection and automatic retry + jittered exponential backoff.
 * Preserves external caller abort signals and avoids hanging the UI on slow or flaky tablet networks.
 */
export async function fetchWithResilience(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: ResilientFetchOptions = {}
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const retries = Math.max(0, options.retries ?? 1);
  const retryDelayMs = options.retryDelayMs ?? 350;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? 2500;
  const retryStatuses = options.retryStatuses ?? DEFAULT_RETRY_STATUSES;
  const validateResponse = options.validateResponse;

  if (isClientOffline()) {
    throw new TypeError("OFFLINE");
  }

  const externalSignal = init.signal;
  let lastError: unknown = null;
  let lastResponse: Response | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (externalSignal?.aborted) {
      throw externalSignal.reason ?? new DOMException("Aborted", "AbortError");
    }

    const { signal, cleanup, didTimeout } = combineSignals(timeoutMs, externalSignal);
    try {
      const res = await fetch(input, { ...init, signal });
      cleanup();

      const valid = validateResponse ? validateResponse(res) : true;
      if (valid && !retryStatuses.includes(res.status)) {
        return res;
      }

      lastResponse = res;
      const isLast = attempt >= retries;
      if (isLast) {
        return res;
      }

      // Compute backoff delay (respect Retry-After when present)
      const retryAfter = parseRetryAfterMs(res.headers.get("retry-after"), maxRetryDelayMs);
      const jitter = Math.floor(Math.random() * 140);
      const backoff = Math.min(maxRetryDelayMs, retryDelayMs * Math.pow(2, attempt) + jitter);
      await waitWithSignal(retryAfter ?? backoff, externalSignal);
    } catch (err) {
      cleanup();
      lastError = err;

      // If caller explicitly aborted (not our internal timeout), stop immediately
      if (externalSignal?.aborted || (isAbortError(err) && !didTimeout())) {
        throw err;
      }

      if (attempt >= retries) {
        throw err;
      }

      const jitter = Math.floor(Math.random() * 140);
      const backoff = Math.min(maxRetryDelayMs, retryDelayMs * Math.pow(2, attempt) + jitter);
      await waitWithSignal(backoff, externalSignal);
    }
  }

  if (lastResponse) return lastResponse;
  throw lastError ?? new Error("REQUEST_FAILED");
}

/**
 * Try multiple candidate endpoints silently in order until one returns an acceptable response.
 */
export async function fetchWithFallback(
  candidates: readonly (RequestInfo | URL)[],
  init: RequestInit = {},
  options: ResilientFetchOptions = {}
): Promise<Response | null> {
  if (candidates.length === 0 || isClientOffline()) return null;

  for (const candidate of candidates) {
    if (init.signal?.aborted) return null;
    try {
      const res = await fetchWithResilience(candidate, init, options);
      const ok = options.validateResponse ? options.validateResponse(res) : res.ok;
      if (ok) return res;
    } catch {
      // Silently move to the next fallback candidate
    }
  }

  return null;
}

/**
 * Safe resilient JSON fetch that never throws and returns null on network/timeout/parse failure.
 */
export async function fetchJsonResilient<T = unknown>(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: ResilientFetchOptions = {}
): Promise<T | null> {
  try {
    const res = await fetchWithResilience(input, init, options);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
