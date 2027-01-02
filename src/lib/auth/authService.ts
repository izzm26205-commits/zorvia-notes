"use client";

import { Capacitor } from "@capacitor/core";
import { GOOGLE_DRIVE_FILE_SCOPE, type AuthMode } from "@/lib/db/zorviaDb";
import { fetchWithResilience } from "@/lib/net/resilientFetch";

export const DEFAULT_GOOGLE_SERVER_CLIENT_ID =
  "698835072272-1rel3293kecmr6i9qpfove3265d3nmq0.apps.googleusercontent.com";

export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "email",
  "profile",
  GOOGLE_DRIVE_FILE_SCOPE,
];

const SESSION_LS_KEY = "zorvia_auth_session_v1";
const ACCOUNTS_LS_KEY = "zorvia_verified_accounts_v2";
const LEGACY_ACCOUNTS_LS_KEY = "zorvia_registered_accounts_v1";
const GOOGLE_CLIENT_ID_LS_KEY = "zorvia_google_client_id_v1";
const EMAILJS_CONFIG_LS_KEY = "zorvia_emailjs_config_v1";
const PENDING_OAUTH_STATE_LS_KEY = "zorvia_pending_oauth_state_v1";
const GOOGLE_TOKEN_LS_KEY = "zorvia_google_token_meta_v1";

const AUTH_IDB_NAME = "ZorviaAuthVault";
const AUTH_IDB_VERSION = 1;
const AUTH_IDB_SESSION_STORE = "session";
const AUTH_IDB_ACCOUNTS_STORE = "accounts";
const AUTH_IDB_META_STORE = "meta";

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;

const DEFAULT_ANDROID_REDIRECT_URI = "https://zorvia-notes.vercel.app";
export const ANDROID_OAUTH_SCHEME_CALLBACK = "com.zorvia.notes://oauth/callback";

export interface GoogleAuthAccount {
  email: string;
  displayName: string;
  avatarUrl: string | null;
  googleSub: string | null;
  idToken?: string | null;
  accessToken: string | null;
  expiresAt: number | null;
  scopes: string[];
  emailVerified: boolean;
}

export interface PersistedAuthSession {
  sessionActive: boolean;
  explicitSignOut: boolean;
  authMode: AuthMode;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  googleSub: string | null;
  googleDriveLinked: boolean;
  googleDriveEmail: string | null;
  googleScopes: string[];
  googleTokenExpiresAt: number | null;
  emailVerified: boolean;
  lastLoginAt: number;
  updatedAt: number;
}

export interface RegisteredAccountRecord {
  email: string; // normalized lowercase key
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerified: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EmailJsConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

interface PendingOtpSession {
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  otpHash: string;
  otpSalt: string;
  expiresAt: number;
  resendAvailableAt: number;
  attemptsLeft: number;
}

interface NativeGoogleAuthResult {
  email?: string;
  displayName?: string;
  name?: string;
  givenName?: string;
  familyName?: string;
  photoUrl?: string | null;
  avatarUrl?: string | null;
  id?: string | null;
  googleSub?: string | null;
  idToken?: string | null;
  serverAuthCode?: string | null;
  accessToken?: string | null;
  expiresIn?: number;
  scopes?: string[];
  emailVerified?: boolean;
  tokenError?: string;
}

interface NativeGoogleAuthPlugin {
  signIn: (options?: { serverClientId?: string }) => Promise<NativeGoogleAuthResult>;
  signOut?: () => Promise<void>;
}

interface ZorviaNativeAuthBridge {
  isNativeAndroid?: () => boolean;
  openExternalOAuth?: (url: string) => void;
}

interface GoogleGsiWindow {
  google?: {
    accounts?: {
      id?: {
        initialize: (cfg: {
          client_id: string;
          callback: (resp: { credential?: string }) => void;
          auto_select?: boolean;
          cancel_on_tap_outside?: boolean;
          ux_mode?: "popup" | "redirect";
        }) => void;
        prompt: (cb?: (notification: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => void) => void;
      };
      oauth2?: {
        initTokenClient: (cfg: {
          client_id: string;
          scope: string;
          ux_mode?: "popup" | "redirect";
          prompt?: string;
          include_granted_scopes?: boolean;
          callback: (resp: {
            access_token?: string;
            expires_in?: number | string;
            scope?: string;
            error?: string;
            error_description?: string;
          }) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => {
          requestAccessToken: (overrideConfig?: {
            prompt?: string;
            hint?: string;
            scope?: string;
          }) => void;
        };
      };
    };
  };
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      NativeGoogleAuth?: NativeGoogleAuthPlugin;
    };
  };
  ZorviaNativeAuth?: ZorviaNativeAuthBridge;
  __zorviaHandleNativeOAuth?: (hashFragment: string) => void;
}

// In-memory only: never persisted to localStorage/IndexedDB before OTP verification
let pendingOtp: PendingOtpSession | null = null;
let inMemoryGoogleAccessToken: string | null = null;
let gsiLoadPromise: Promise<void> | null = null;

// SHA-256 digest of legacy owner credential for backward compatibility without storing plaintext
const LEGACY_OWNER_EMAIL = "izzm26205@gmail.com";
const LEGACY_OWNER_CRED_SHA256 =
  "d9f09cdff2d2a2153c994a6fdca71c66cc7579ad7c9229528ed92421888e8ba5";

// ---------- Low-level Crypto Helpers ----------

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHex(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", enc);
  return bytesToHex(new Uint8Array(digest));
}

async function hashSecret(secret: string, salt: string): Promise<string> {
  return sha256Hex(`zorvia_v2:${salt}:${secret}`);
}

export function generateSixDigitOtp(): string {
  // Rejection sampling avoids modulo bias
  const maxValid = 999999;
  const range = maxValid + 1;
  const buf = new Uint32Array(1);
  let num = 0;
  do {
    crypto.getRandomValues(buf);
    num = buf[0] & 0x00ffffff;
  } while (num >= Math.floor(0x01000000 / range) * range);
  return String(num % range).padStart(OTP_LENGTH, "0");
}

// ---------- IndexedDB Auth Vault (paired with localStorage) ----------

function openAuthVault(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(AUTH_IDB_NAME, AUTH_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUTH_IDB_SESSION_STORE)) {
          db.createObjectStore(AUTH_IDB_SESSION_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(AUTH_IDB_ACCOUNTS_STORE)) {
          db.createObjectStore(AUTH_IDB_ACCOUNTS_STORE, { keyPath: "email" });
        }
        if (!db.objectStoreNames.contains(AUTH_IDB_META_STORE)) {
          db.createObjectStore(AUTH_IDB_META_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openAuthVault();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openAuthVault();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openAuthVault();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------- Dual-Persistence Session Management (localStorage + IndexedDB) ----------

export function readSessionFromLocalStorage(): PersistedAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAuthSession>;
    if (typeof parsed !== "object" || parsed === null) return null;
    if (typeof parsed.sessionActive !== "boolean") return null;
    return {
      sessionActive: parsed.sessionActive,
      explicitSignOut: Boolean(parsed.explicitSignOut),
      authMode: (parsed.authMode as AuthMode) || "guest",
      email: parsed.email ?? null,
      displayName: parsed.displayName || "Zorvia Member",
      avatarUrl: parsed.avatarUrl ?? null,
      googleSub: parsed.googleSub ?? null,
      googleDriveLinked: Boolean(parsed.googleDriveLinked),
      googleDriveEmail: parsed.googleDriveEmail ?? null,
      googleScopes: Array.isArray(parsed.googleScopes) ? parsed.googleScopes : [],
      googleTokenExpiresAt:
        typeof parsed.googleTokenExpiresAt === "number"
          ? parsed.googleTokenExpiresAt
          : null,
      emailVerified: Boolean(parsed.emailVerified),
      lastLoginAt:
        typeof parsed.lastLoginAt === "number" ? parsed.lastLoginAt : Date.now(),
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function readPersistedAuthSession(): Promise<PersistedAuthSession | null> {
  const ls = readSessionFromLocalStorage();
  const idbWrap = await idbGet<{ key: string; value: PersistedAuthSession }>(
    AUTH_IDB_SESSION_STORE,
    "active"
  );
  const idb = idbWrap?.value ?? null;

  if (ls && idb) {
    // Pick the most recently updated snapshot and heal the other store
    const latest = ls.updatedAt >= idb.updatedAt ? ls : idb;
    if (latest === ls && idb.updatedAt < ls.updatedAt) {
      await idbPut(AUTH_IDB_SESSION_STORE, { key: "active", value: ls });
    } else if (latest === idb && ls.updatedAt < idb.updatedAt) {
      try {
        window.localStorage.setItem(SESSION_LS_KEY, JSON.stringify(idb));
      } catch {
        // Ignore quota issues
      }
    }
    return latest;
  }

  if (ls) {
    await idbPut(AUTH_IDB_SESSION_STORE, { key: "active", value: ls });
    return ls;
  }

  if (idb) {
    try {
      window.localStorage.setItem(SESSION_LS_KEY, JSON.stringify(idb));
    } catch {
      // Ignore quota issues
    }
    return idb;
  }

  return null;
}

export async function writePersistedAuthSession(
  session: PersistedAuthSession
): Promise<void> {
  const stamped: PersistedAuthSession = {
    ...session,
    updatedAt: Date.now(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SESSION_LS_KEY, JSON.stringify(stamped));
    } catch {
      // Ignore quota issues
    }
  }
  await idbPut(AUTH_IDB_SESSION_STORE, { key: "active", value: stamped });
}

export async function markExplicitSignOut(): Promise<void> {
  inMemoryGoogleAccessToken = null;
  try {
    void getNativeGoogleAuthPlugin()?.signOut?.().catch(() => {});
  } catch {
    // Ignore if native plugin is unavailable
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(GOOGLE_TOKEN_LS_KEY);
    } catch {
      // Ignore
    }
  }
  await idbDelete(AUTH_IDB_META_STORE, "google_access_token");
  await writePersistedAuthSession({
    sessionActive: false,
    explicitSignOut: true,
    authMode: "guest",
    email: null,
    displayName: "",
    avatarUrl: null,
    googleSub: null,
    googleDriveLinked: false,
    googleDriveEmail: null,
    googleScopes: [],
    googleTokenExpiresAt: null,
    emailVerified: false,
    lastLoginAt: 0,
    updatedAt: Date.now(),
  });
}

export async function saveGoogleAccessToken(
  token: string,
  expiresAt: number
): Promise<void> {
  inMemoryGoogleAccessToken = token;
  const meta = { token, expiresAt, savedAt: Date.now() };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GOOGLE_TOKEN_LS_KEY, JSON.stringify(meta));
    } catch {
      // Ignore
    }
  }
  await idbPut(AUTH_IDB_META_STORE, { key: "google_access_token", value: meta });
}

export async function getValidGoogleAccessToken(): Promise<string | null> {
  if (inMemoryGoogleAccessToken) return inMemoryGoogleAccessToken;
  try {
    const raw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(GOOGLE_TOKEN_LS_KEY)
        : null;
    if (raw) {
      const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
      if (parsed.token && parsed.expiresAt && parsed.expiresAt > Date.now() + 30_000) {
        inMemoryGoogleAccessToken = parsed.token;
        return parsed.token;
      }
    }
  } catch {
    // Ignore
  }
  const idbMeta = await idbGet<{
    key: string;
    value: { token?: string; expiresAt?: number };
  }>(AUTH_IDB_META_STORE, "google_access_token");
  if (
    idbMeta?.value?.token &&
    idbMeta.value.expiresAt &&
    idbMeta.value.expiresAt > Date.now() + 30_000
  ) {
    inMemoryGoogleAccessToken = idbMeta.value.token;
    return idbMeta.value.token;
  }
  return null;
}

// ---------- Registered Accounts Vault (salted SHA-256) ----------

function readAccountsMapLS(): Record<string, RegisteredAccountRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RegisteredAccountRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAccountsMapLS(map: Record<string, RegisteredAccountRecord>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACCOUNTS_LS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota issues
  }
}

function readLegacyAccountPassword(email: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LEGACY_ACCOUNTS_LS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map?.[email] === "string" ? map[email] : null;
  } catch {
    return null;
  }
}

function removeLegacyAccountEntry(email: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LEGACY_ACCOUNTS_LS_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    if (map && email in map) {
      delete map[email];
      window.localStorage.setItem(LEGACY_ACCOUNTS_LS_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore
  }
}

export async function getRegisteredAccount(
  rawEmail: string
): Promise<RegisteredAccountRecord | null> {
  const email = rawEmail.trim().toLowerCase();
  const lsMap = readAccountsMapLS();
  const fromLs = lsMap[email] ?? null;
  const fromIdb = await idbGet<RegisteredAccountRecord>(
    AUTH_IDB_ACCOUNTS_STORE,
    email
  );

  if (fromLs && fromIdb) {
    const latest = fromLs.updatedAt >= fromIdb.updatedAt ? fromLs : fromIdb;
    if (latest === fromLs && fromIdb.updatedAt < fromLs.updatedAt) {
      await idbPut(AUTH_IDB_ACCOUNTS_STORE, fromLs);
    } else if (latest === fromIdb && fromLs.updatedAt < fromIdb.updatedAt) {
      lsMap[email] = fromIdb;
      writeAccountsMapLS(lsMap);
    }
    return latest;
  }

  if (fromLs) {
    await idbPut(AUTH_IDB_ACCOUNTS_STORE, fromLs);
    return fromLs;
  }

  if (fromIdb) {
    lsMap[email] = fromIdb;
    writeAccountsMapLS(lsMap);
    return fromIdb;
  }

  return null;
}

export async function saveRegisteredAccount(
  record: RegisteredAccountRecord
): Promise<void> {
  const normalized: RegisteredAccountRecord = {
    ...record,
    email: record.email.trim().toLowerCase(),
    updatedAt: Date.now(),
  };
  const lsMap = readAccountsMapLS();
  lsMap[normalized.email] = normalized;
  writeAccountsMapLS(lsMap);
  await idbPut(AUTH_IDB_ACCOUNTS_STORE, normalized);
}

export async function isEmailRegistered(rawEmail: string): Promise<boolean> {
  const email = rawEmail.trim().toLowerCase();
  if (email === LEGACY_OWNER_EMAIL) return true;
  const existing = await getRegisteredAccount(email);
  if (existing) return true;
  return Boolean(readLegacyAccountPassword(email));
}

export async function verifyEmailSignIn(
  rawEmail: string,
  password: string
): Promise<
  | { ok: true; email: string; displayName: string; emailVerified: boolean }
  | { ok: false; code: "NOT_FOUND" | "WRONG_PASSWORD" }
> {
  const email = rawEmail.trim().toLowerCase();

  if (email === LEGACY_OWNER_EMAIL) {
    const digest = await sha256Hex(password);
    if (digest === LEGACY_OWNER_CRED_SHA256) {
      return {
        ok: true,
        email,
        displayName: "Zorvia Owner",
        emailVerified: true,
      };
    }
    // Also allow if the owner later updated/verified via OTP account record
    const existingOwner = await getRegisteredAccount(email);
    if (existingOwner) {
      const check = await hashSecret(password, existingOwner.passwordSalt);
      if (check === existingOwner.passwordHash) {
        return {
          ok: true,
          email,
          displayName: existingOwner.displayName,
          emailVerified: existingOwner.emailVerified,
        };
      }
    }
    return { ok: false, code: "WRONG_PASSWORD" };
  }

  const account = await getRegisteredAccount(email);
  if (account) {
    const computed = await hashSecret(password, account.passwordSalt);
    if (computed !== account.passwordHash) {
      return { ok: false, code: "WRONG_PASSWORD" };
    }
    return {
      ok: true,
      email: account.email,
      displayName: account.displayName,
      emailVerified: account.emailVerified,
    };
  }

  // Seamless one-time migration from legacy plaintext localStorage entry
  const legacyPass = readLegacyAccountPassword(email);
  if (legacyPass !== null) {
    if (legacyPass !== password) {
      return { ok: false, code: "WRONG_PASSWORD" };
    }
    const salt = randomHex(16);
    const hash = await hashSecret(password, salt);
    const displayName =
      email.split("@")[0]?.replace(/[._-]/g, " ") || "Zorvia Member";
    const now = Date.now();
    await saveRegisteredAccount({
      email,
      displayName,
      passwordHash: hash,
      passwordSalt: salt,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    });
    removeLegacyAccountEntry(email);
    return { ok: true, email, displayName, emailVerified: false };
  }

  return { ok: false, code: "NOT_FOUND" };
}

// ---------- Runtime Config Helpers (Google OAuth + EmailJS) ----------

export function getGoogleClientId(): string | null {
  const envVal = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (envVal) return envVal;
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(GOOGLE_CLIENT_ID_LS_KEY)?.trim();
    return stored || null;
  } catch {
    return null;
  }
}

export function saveGoogleClientId(rawClientId: string): boolean {
  const clean = rawClientId.trim();
  if (!clean || !clean.includes(".apps.googleusercontent.com")) return false;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GOOGLE_CLIENT_ID_LS_KEY, clean);
    } catch {
      return false;
    }
  }
  return true;
}

export function getEmailJsConfig(): EmailJsConfig | null {
  const envService = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID?.trim();
  const envTemplate = process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID?.trim();
  const envKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY?.trim();
  if (envService && envTemplate && envKey) {
    return {
      serviceId: envService,
      templateId: envTemplate,
      publicKey: envKey,
    };
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(EMAILJS_CONFIG_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EmailJsConfig>;
    if (parsed.serviceId && parsed.templateId && parsed.publicKey) {
      return {
        serviceId: parsed.serviceId.trim(),
        templateId: parsed.templateId.trim(),
        publicKey: parsed.publicKey.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveEmailJsConfig(config: EmailJsConfig): boolean {
  const serviceId = config.serviceId.trim();
  const templateId = config.templateId.trim();
  const publicKey = config.publicKey.trim();
  if (!serviceId || !templateId || !publicKey) return false;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        EMAILJS_CONFIG_LS_KEY,
        JSON.stringify({ serviceId, templateId, publicKey })
      );
    } catch {
      return false;
    }
  }
  return true;
}

// ---------- Real EmailJS 6-Digit OTP Verification ----------

async function sendOtpViaEmailJs(params: {
  email: string;
  displayName: string;
  otpCode: string;
  locale: "en" | "ar";
}): Promise<{ ok: true } | { ok: false; reason: "NOT_CONFIGURED" | "SEND_FAILED"; message?: string }> {
  const cfg = getEmailJsConfig();
  if (!cfg) {
    return { ok: false, reason: "NOT_CONFIGURED" };
  }

  try {
    const res = await fetchWithResilience(
      "https://api.emailjs.com/api/v1.0/email/send",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: cfg.serviceId,
          template_id: cfg.templateId,
          user_id: cfg.publicKey,
          template_params: {
            to_email: params.email,
            email: params.email,
            user_email: params.email,
            to_name: params.displayName,
            user_name: params.displayName,
            name: params.displayName,
            otp_code: params.otpCode,
            code: params.otpCode,
            passcode: params.otpCode,
            verification_code: params.otpCode,
            app_name: "Zorvia Notes",
            time: "10 minutes",
            expires_in: params.locale === "ar" ? "10 دقائق" : "10 minutes",
            message:
              params.locale === "ar"
                ? `رمز التحقق الخاص بك في Zorvia Notes هو: ${params.otpCode}. صالح لمدة 10 دقائق.`
                : `Your Zorvia Notes verification code is: ${params.otpCode}. Valid for 10 minutes.`,
          },
        }),
      },
      { timeoutMs: 12000, retries: 1, retryDelayMs: 400 }
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return {
        ok: false,
        reason: "SEND_FAILED",
        message: detail || `HTTP ${res.status}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: "SEND_FAILED",
      message: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function startEmailSignupOtp(params: {
  email: string;
  password: string;
  displayName: string;
  locale: "en" | "ar";
}): Promise<
  | { ok: true; expiresAt: number; resendAvailableAt: number }
  | {
      ok: false;
      reason: "ALREADY_EXISTS" | "NOT_CONFIGURED" | "SEND_FAILED";
      message?: string;
    }
> {
  const email = params.email.trim().toLowerCase();
  if (await isEmailRegistered(email)) {
    return { ok: false, reason: "ALREADY_EXISTS" };
  }

  const displayName =
    params.displayName.trim() ||
    email.split("@")[0]?.replace(/[._-]/g, " ") ||
    "Zorvia Member";

  const otpCode = generateSixDigitOtp();
  const sendResult = await sendOtpViaEmailJs({
    email,
    displayName,
    otpCode,
    locale: params.locale,
  });

  if (!sendResult.ok) {
    return sendResult;
  }

  const passwordSalt = randomHex(16);
  const passwordHash = await hashSecret(params.password, passwordSalt);
  const otpSalt = randomHex(16);
  const otpHash = await hashSecret(otpCode, otpSalt);
  const now = Date.now();

  pendingOtp = {
    email,
    displayName,
    passwordHash,
    passwordSalt,
    otpHash,
    otpSalt,
    expiresAt: now + OTP_EXPIRY_MS,
    resendAvailableAt: now + OTP_RESEND_COOLDOWN_MS,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  };

  return {
    ok: true,
    expiresAt: pendingOtp.expiresAt,
    resendAvailableAt: pendingOtp.resendAvailableAt,
  };
}

export async function resendEmailSignupOtp(locale: "en" | "ar"): Promise<
  | { ok: true; expiresAt: number; resendAvailableAt: number }
  | {
      ok: false;
      reason: "NO_PENDING" | "COOLDOWN" | "NOT_CONFIGURED" | "SEND_FAILED";
      waitSeconds?: number;
      message?: string;
    }
> {
  if (!pendingOtp) {
    return { ok: false, reason: "NO_PENDING" };
  }
  const now = Date.now();
  if (now < pendingOtp.resendAvailableAt) {
    return {
      ok: false,
      reason: "COOLDOWN",
      waitSeconds: Math.ceil((pendingOtp.resendAvailableAt - now) / 1000),
    };
  }

  const otpCode = generateSixDigitOtp();
  const sendResult = await sendOtpViaEmailJs({
    email: pendingOtp.email,
    displayName: pendingOtp.displayName,
    otpCode,
    locale,
  });

  if (!sendResult.ok) {
    return sendResult;
  }

  const otpSalt = randomHex(16);
  const otpHash = await hashSecret(otpCode, otpSalt);
  pendingOtp = {
    ...pendingOtp,
    otpHash,
    otpSalt,
    expiresAt: Date.now() + OTP_EXPIRY_MS,
    resendAvailableAt: Date.now() + OTP_RESEND_COOLDOWN_MS,
    attemptsLeft: OTP_MAX_ATTEMPTS,
  };

  return {
    ok: true,
    expiresAt: pendingOtp.expiresAt,
    resendAvailableAt: pendingOtp.resendAvailableAt,
  };
}

export async function verifyEmailSignupOtp(codeInput: string): Promise<
  | { ok: true; email: string; displayName: string }
  | {
      ok: false;
      reason: "NO_PENDING" | "EXPIRED" | "TOO_MANY_ATTEMPTS" | "INVALID_CODE";
      attemptsLeft?: number;
    }
> {
  if (!pendingOtp) {
    return { ok: false, reason: "NO_PENDING" };
  }
  if (Date.now() > pendingOtp.expiresAt) {
    pendingOtp = null;
    return { ok: false, reason: "EXPIRED" };
  }
  if (pendingOtp.attemptsLeft <= 0) {
    pendingOtp = null;
    return { ok: false, reason: "TOO_MANY_ATTEMPTS" };
  }

  const cleanCode = codeInput.replace(/\D/g, "");
  const computed = await hashSecret(cleanCode, pendingOtp.otpSalt);
  if (cleanCode.length !== OTP_LENGTH || computed !== pendingOtp.otpHash) {
    pendingOtp.attemptsLeft -= 1;
    const remaining = pendingOtp.attemptsLeft;
    if (remaining <= 0) {
      pendingOtp = null;
      return { ok: false, reason: "TOO_MANY_ATTEMPTS", attemptsLeft: 0 };
    }
    return { ok: false, reason: "INVALID_CODE", attemptsLeft: remaining };
  }

  // Verified! Now and only now persist the account & hashed password permanently
  const now = Date.now();
  const verifiedAccount: RegisteredAccountRecord = {
    email: pendingOtp.email,
    displayName: pendingOtp.displayName,
    passwordHash: pendingOtp.passwordHash,
    passwordSalt: pendingOtp.passwordSalt,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  };
  await saveRegisteredAccount(verifiedAccount);
  pendingOtp = null;

  return {
    ok: true,
    email: verifiedAccount.email,
    displayName: verifiedAccount.displayName,
  };
}

export function clearPendingOtp(): void {
  pendingOtp = null;
}

// ---------- Real Google OAuth / Google Identity Services ----------

export function getNativeGoogleAuthPlugin(): NativeGoogleAuthPlugin | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as GoogleGsiWindow;
  const plugin = win.Capacitor?.Plugins?.NativeGoogleAuth;
  if (plugin && typeof plugin.signIn === "function") {
    return plugin;
  }
  return null;
}

export function isNativeAndroidCapacitor(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as GoogleGsiWindow;
  try {
    if (Capacitor.isNativePlatform()) {
      return true;
    }
  } catch {
    // Ignore if Capacitor bridge is unavailable
  }
  if (win.Capacitor?.isNativePlatform?.()) return true;
  if (getNativeGoogleAuthPlugin()) return true;
  return Boolean(win.ZorviaNativeAuth?.isNativeAndroid?.());
}

export function loadGoogleGsiScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (getNativeGoogleAuthPlugin()) return Promise.resolve();
  const win = window as unknown as GoogleGsiWindow;
  if (win.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          gsiLoadPromise = null;
          reject(new Error("GSI_LOAD_FAILED"));
        },
        { once: true }
      );
      if (win.google?.accounts?.oauth2) {
        resolve();
      }
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error("GSI_LOAD_FAILED"));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export async function fetchGoogleUserInfo(
  accessToken: string,
  expiresInSeconds?: number | string,
  scopeStr?: string
): Promise<GoogleAuthAccount> {
  const res = await fetchWithResilience(
    "https://www.googleapis.com/oauth2/v3/userinfo",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    { timeoutMs: 10000, retries: 1, retryDelayMs: 300 }
  );

  if (!res.ok) {
    throw new Error(`GOOGLE_USERINFO_FAILED_${res.status}`);
  }

  const data = (await res.json()) as {
    sub?: string;
    name?: string;
    given_name?: string;
    email?: string;
    picture?: string;
    email_verified?: boolean;
  };

  if (!data.email) {
    throw new Error("GOOGLE_EMAIL_MISSING");
  }

  const expSec = Number(expiresInSeconds);
  const expiresAt =
    Number.isFinite(expSec) && expSec > 0 ? Date.now() + expSec * 1000 : Date.now() + 3600 * 1000;

  const scopes = scopeStr
    ? scopeStr
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : GOOGLE_OAUTH_SCOPES;

  await saveGoogleAccessToken(accessToken, expiresAt);

  return {
    email: data.email.trim().toLowerCase(),
    displayName:
      data.name?.trim() ||
      data.given_name?.trim() ||
      data.email.split("@")[0] ||
      "Google User",
    avatarUrl: data.picture ?? null,
    googleSub: data.sub ?? null,
    accessToken,
    expiresAt,
    scopes,
    emailVerified: Boolean(data.email_verified ?? true),
  };
}

function getOAuthRedirectUri(): string {
  if (typeof window === "undefined") return DEFAULT_ANDROID_REDIRECT_URI;
  const origin = window.location.origin.replace(/\/+$/, "");
  if (origin.startsWith("https://") || origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1")) {
    return origin;
  }
  return DEFAULT_ANDROID_REDIRECT_URI;
}

function buildGoogleOAuthUrl(clientId: string, state: string, mode: "signin" | "link"): string {
  const redirectUri = getOAuthRedirectUri();

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "token");
  url.searchParams.set("scope", GOOGLE_OAUTH_SCOPES.join(" "));
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", `${state}:${mode}`);
  return url.toString();
}

async function savePendingOAuthState(state: string, mode: "signin" | "link"): Promise<void> {
  const payload = { state, mode, createdAt: Date.now() };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PENDING_OAUTH_STATE_LS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  }
  await idbPut(AUTH_IDB_META_STORE, { key: "pending_oauth_state", value: payload });
}

async function readAndClearPendingOAuthState(): Promise<{
  state: string;
  mode: "signin" | "link";
  createdAt: number;
} | null> {
  let payload: { state: string; mode: "signin" | "link"; createdAt: number } | null = null;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(PENDING_OAUTH_STATE_LS_KEY);
      if (raw) {
        payload = JSON.parse(raw);
      }
      window.localStorage.removeItem(PENDING_OAUTH_STATE_LS_KEY);
    } catch {
      // Ignore
    }
  }
  if (!payload) {
    const idbRes = await idbGet<{
      key: string;
      value: { state: string; mode: "signin" | "link"; createdAt: number };
    }>(AUTH_IDB_META_STORE, "pending_oauth_state");
    payload = idbRes?.value ?? null;
  }
  await idbDelete(AUTH_IDB_META_STORE, "pending_oauth_state");
  return payload;
}

export type GoogleOAuthLaunchResult =
  | { ok: true; account: GoogleAuthAccount }
  | {
      ok: false;
      reason:
        | "NOT_CONFIGURED"
        | "REDIRECT_STARTED"
        | "CANCELLED"
        | "SCRIPT_FAILED"
        | "FAILED";
      message?: string;
    };

async function startNativeGoogleSignIn(
  plugin: NativeGoogleAuthPlugin
): Promise<GoogleOAuthLaunchResult> {
  try {
    const serverClientId = getGoogleClientId() || DEFAULT_GOOGLE_SERVER_CLIENT_ID;
    const res = await plugin.signIn({ serverClientId });
    const email = res?.email?.trim().toLowerCase();
    if (!email) {
      return {
        ok: false,
        reason: "FAILED",
        message: "لم يتم استلام البريد الإلكتروني من حساب Google.",
      };
    }

    const expSec = Number(res.expiresIn);
    const expiresAt =
      Number.isFinite(expSec) && expSec > 0
        ? Date.now() + expSec * 1000
        : Date.now() + 3600 * 1000;

    const accessToken =
      typeof res.accessToken === "string" && res.accessToken.trim().length > 0
        ? res.accessToken.trim()
        : null;
    if (accessToken) {
      await saveGoogleAccessToken(accessToken, expiresAt);
    }

    const scopes =
      Array.isArray(res.scopes) && res.scopes.length > 0
        ? res.scopes.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        : GOOGLE_OAUTH_SCOPES;

    const displayName =
      res.displayName?.trim() ||
      res.name?.trim() ||
      res.givenName?.trim() ||
      email.split("@")[0] ||
      "Google User";

    return {
      ok: true,
      account: {
        email,
        displayName,
        avatarUrl: res.avatarUrl ?? res.photoUrl ?? null,
        googleSub: res.googleSub ?? res.id ?? null,
        idToken: res.idToken ?? null,
        accessToken,
        expiresAt,
        scopes: scopes.length > 0 ? scopes : GOOGLE_OAUTH_SCOPES,
        emailVerified: Boolean(res.emailVerified ?? true),
      },
    };
  } catch (err) {
    const errorObj = err as { code?: string; message?: string } | null;
    const code = String(errorObj?.code ?? "");
    const message =
      err instanceof Error ? err.message : String(errorObj?.message ?? err ?? "");
    if (
      code === "CANCELLED" ||
      /cancel|12501/i.test(`${code} ${message}`)
    ) {
      return { ok: false, reason: "CANCELLED" };
    }
    return {
      ok: false,
      reason: "FAILED",
      message: message || "تعذر إتمام تسجيل الدخول الأصلي بحساب Google.",
    };
  }
}

export async function startGoogleOAuth(
  mode: "signin" | "link" = "signin"
): Promise<GoogleOAuthLaunchResult> {
  // Prefer Native Android Google Sign-In (System Account Chooser Dialog inside the app)
  // whenever running inside the Capacitor Android wrapper with NativeGoogleAuth registered.
  const nativePlugin = getNativeGoogleAuthPlugin();
  if (nativePlugin) {
    return await startNativeGoogleSignIn(nativePlugin);
  }

  const clientId = getGoogleClientId();
  if (!clientId) {
    return { ok: false, reason: "NOT_CONFIGURED" };
  }

  const win = window as unknown as GoogleGsiWindow;

  // On web browsers (and older APKs without NativeGoogleAuth), use Google Identity Services (GIS).
  // GIS popup mode uses window.location.origin (no custom unregistered redirect_uri), eliminating Error 400: redirect_uri_mismatch
  // and showing the real Google Account Chooser directly without kicking users out to a broken external browser.
  if (!win.google?.accounts?.oauth2) {
    try {
      await loadGoogleGsiScript();
    } catch {
      return { ok: false, reason: "SCRIPT_FAILED" };
    }
  }

  if (!win.google?.accounts?.oauth2) {
    return { ok: false, reason: "SCRIPT_FAILED" };
  }

  return await new Promise<GoogleOAuthLaunchResult>((resolve) => {
    let settled = false;
    const finish = (result: GoogleOAuthLaunchResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const client = win.google!.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_OAUTH_SCOPES.join(" "),
        ux_mode: "popup",
        prompt: "select_account",
        include_granted_scopes: true,
        callback: async (resp) => {
          if (resp.error) {
            if (resp.error === "access_denied") {
              finish({ ok: false, reason: "CANCELLED" });
            } else {
              const rawMsg = resp.error_description || resp.error;
              const friendly = /redirect_uri_mismatch|origin_mismatch/i.test(rawMsg)
                ? `تأكد من إضافة النطاق ${getOAuthRedirectUri()} في Authorized JavaScript origins و Authorized redirect URIs داخل Google Cloud Console.`
                : rawMsg;
              finish({
                ok: false,
                reason: "FAILED",
                message: friendly,
              });
            }
            return;
          }
          if (!resp.access_token) {
            finish({ ok: false, reason: "CANCELLED" });
            return;
          }
          try {
            const account = await fetchGoogleUserInfo(
              resp.access_token,
              resp.expires_in,
              resp.scope
            );
            finish({ ok: true, account });
          } catch (err) {
            finish({
              ok: false,
              reason: "FAILED",
              message: err instanceof Error ? err.message : "Failed to fetch Google profile",
            });
          }
        },
        error_callback: async (err) => {
          if (err?.type === "popup_failed_to_open") {
            // Only fall back to implicit redirect with exact window.location.origin when popups are strictly blocked
            const statePrefix = isNativeAndroidCapacitor() ? "android_cap_" : "web_oauth_";
            const state = `${statePrefix}${randomHex(16)}`;
            await savePendingOAuthState(state, mode);
            const oauthUrl = buildGoogleOAuthUrl(clientId, state, mode);
            if (isNativeAndroidCapacitor() && win.ZorviaNativeAuth?.openExternalOAuth) {
              win.ZorviaNativeAuth.openExternalOAuth(oauthUrl);
            } else {
              window.location.assign(oauthUrl);
            }
            finish({ ok: false, reason: "REDIRECT_STARTED" });
            return;
          }
          if (err?.type === "popup_closed") {
            finish({ ok: false, reason: "CANCELLED" });
            return;
          }
          const errText = err?.message || err?.type || "OAuth popup error";
          finish({
            ok: false,
            reason: "FAILED",
            message: /redirect_uri_mismatch|origin_mismatch/i.test(errText)
              ? `تأكد من إضافة النطاق ${getOAuthRedirectUri()} في Authorized JavaScript origins داخل Google Cloud Console.`
              : errText,
          });
        },
      });

      client.requestAccessToken({ prompt: "select_account" });
    } catch (err) {
      finish({
        ok: false,
        reason: "FAILED",
        message: err instanceof Error ? err.message : "OAuth launch error",
      });
    }
  });
}

export type OAuthCallbackResult =
  | { status: "none" }
  | { status: "bounced_to_android" }
  | { status: "success"; account: GoogleAuthAccount; mode: "signin" | "link" }
  | { status: "error"; message: string };

export async function consumeOAuthCallbackFragment(
  rawHash?: string
): Promise<OAuthCallbackResult> {
  if (typeof window === "undefined") return { status: "none" };
  const hash = rawHash ?? window.location.hash;
  if (!hash || (!hash.includes("access_token=") && !hash.includes("error="))) {
    return { status: "none" };
  }

  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(fragment);
  const fullState = params.get("state") || "";
  const accessToken = params.get("access_token");
  const error = params.get("error");
  const errorDescription = params.get("error_description");
  const expiresIn = params.get("expires_in") || undefined;
  const scopeStr = params.get("scope") || undefined;

  // If Chrome opened the redirect for the Android APK, immediately bounce back to the app scheme
  if (fullState.startsWith("android_cap_") && !isNativeAndroidCapacitor() && !rawHash) {
    window.location.replace(`${ANDROID_OAUTH_SCHEME_CALLBACK}#${fragment}`);
    return { status: "bounced_to_android" };
  }

  // Clean token from address bar immediately
  if (!rawHash) {
    try {
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search
      );
    } catch {
      // Ignore
    }
  }

  const [stateNonce, modePart] = fullState.split(":");
  const pending = await readAndClearPendingOAuthState();

  if (
    !pending ||
    pending.state !== stateNonce ||
    Date.now() - pending.createdAt > 15 * 60 * 1000
  ) {
    return {
      status: "error",
      message: "OAuth session expired or invalid state. Please try again.",
    };
  }

  const mode: "signin" | "link" =
    modePart === "link" || pending.mode === "link" ? "link" : "signin";

  if (error || !accessToken) {
    return {
      status: "error",
      message: errorDescription || error || "Google sign-in was cancelled.",
    };
  }

  try {
    const account = await fetchGoogleUserInfo(accessToken, expiresIn, scopeStr);
    return { status: "success", account, mode };
  } catch (err) {
    return {
      status: "error",
      message:
        err instanceof Error ? err.message : "Failed to load Google account profile.",
    };
  }
}
