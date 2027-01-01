import Dexie, { type Table } from "dexie";

export type PlanType = "FREE" | "VIP" | "VIP_UNLIMITED";
export type AuthMode = "guest" | "google" | "email";
export type PageOrientation = "portrait" | "landscape";
export type PageType = "pdf" | "blank";
export type PdfWorkspaceMode = "pdf-only" | "surround" | "split";
export type StrokeCoordSpace = "page" | "workspace";
export type PdfMarginPatternType = "blank" | "lined" | "grid" | "dots";

export interface PdfDocumentRecord {
  id: string;
  ownerUserId?: string;
  notebookId: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  numPages: number;
  isEncrypted: boolean;
  data: Blob;
  createdAt: number;
  updatedAt: number;
}

export interface FolderRecord {
  id: string;
  ownerUserId?: string;
  name: string;
  color: string;
  icon: string;
  parentId: string | null;
  sortOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export interface NotebookRecord {
  id: string;
  ownerUserId?: string;
  title: string;
  subjectTag?: string;
  folderId: string | null;
  coverColor: string;
  coverTheme: string;
  coverDesignId?: string;
  templateId: string;
  paperColor?: string;
  paperSpacingMm?: number;
  paperLineOpacity?: number;
  orientation?: PageOrientation;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: number | null;
  lastOpenedAt?: number | null;
  sourcePdfDocId?: string;
  lastActivePageId?: string;
  lastZoom?: number;
  lastPanX?: number;
  lastPanY?: number;
  lastPdfWorkspaceMode?: PdfWorkspaceMode;
  lastSplitZoom?: number;
  lastSplitPanX?: number;
  lastSplitPanY?: number;
  lastSplitRatio?: number;
  lastSplitSwapped?: boolean;
  pageCount: number;
  previewThumbnail?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PageStampRecord {
  id: string;
  kind: "calc-result" | "calc-graph" | "calc-table" | "calc-converter";
  title: string;
  expression?: string;
  resultText: string;
  imageDataUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  createdAt: number;
}

export interface PageTextBoxRecord {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface PageShapeRecord {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string;
  strokeWidth: number;
  filled: boolean;
  opacity?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PageRecord {
  id: string;
  ownerUserId?: string;
  notebookId: string;
  pageNumber: number;
  pageType?: PageType;
  pdfDocId?: string;
  pdfSourcePageNumber?: number;
  pdfRotation?: number;
  pdfWorkspaceMode?: PdfWorkspaceMode;
  pdfMarginEnabled?: boolean;
  pdfMarginColor?: string;
  pdfMarginPattern?: PdfMarginPatternType;
  pdfMarginSideWidth?: number;
  pdfMarginBottomHeight?: number;
  templateId: string;
  backgroundColor: string;
  paperSpacingMm?: number;
  paperLineOpacity?: number;
  orientation?: PageOrientation;
  width: number;
  height: number;
  isBookmarked?: boolean;
  bookmarkLabel?: string;
  textContent?: string;
  pdfBackgroundDataUrl?: string;
  textBoxes?: PageTextBoxRecord[];
  stamps?: PageStampRecord[];
  shapes?: PageShapeRecord[];
  createdAt: number;
  updatedAt: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX?: number;
  tiltY?: number;
  timestamp: number;
}

export interface StrokeRecord {
  id: string;
  ownerUserId?: string;
  pageId: string;
  notebookId: string;
  /** Coordinate space separation: "page" = PDF page-relative; "workspace" = infinite surround/split space */
  coordSpace?: StrokeCoordSpace;
  /** Linked logical page number for workspace strokes */
  workspacePageNumber?: number;
  brushId: string;
  color: string;
  width: number;
  opacity: number;
  points: StrokePoint[];
  blendMode?: "source-over" | "multiply" | "screen";
  layer?: "highlight" | "ink";
  stabilization?: number;
  dashPattern?: number[];
  nibAngleDeg?: number;
  nibRatio?: number;
  grainStrength?: number;
  glowBlur?: number;
  pressureCurve?: "linear" | "soft" | "firm" | "flat";
  pressureSensitivity?: number;
  renderStyle?: string;
  createdAt: number;
}

export interface ColorPaletteRecord {
  id: string;
  name: string;
  colors: string[];
  createdAt: number;
  updatedAt: number;
}

export interface FavoriteColorRecord {
  hex: string; // normalized uppercase #RRGGBB primary key
  createdAt: number;
}

export interface AudioRecordingRecord {
  id: string;
  ownerUserId?: string;
  notebookId: string;
  pageId: string | null;
  title: string;
  durationMs: number;
  mimeType: string;
  blob: Blob;
  transcript?: string;
  createdAt: number;
}

export interface UserProfileRecord {
  id: string; // singleton "active_user"
  authMode: AuthMode;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  googleDriveLinked: boolean;
  googleDriveEmail: string | null;
  googleScopes: string[];
  lastCloudSyncAt: number | null;
  sessionActive?: boolean;
  emailVerified?: boolean;
  googleSub?: string | null;
  googleTokenExpiresAt?: number | null;
  lastLoginAt?: number | null;
  plan_type: PlanType;
  storage_limit_gb: number;
  storage_used_bytes: number;
  ai_daily_credits: number;
  ai_credits_max: number;
  ai_credits_reset_at: number;
  createdAt: number;
  updatedAt: number;
}

export const GOOGLE_DRIVE_FILE_SCOPE =
  "https://www.googleapis.com/auth/drive.file";

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const DEFAULT_ENTITLEMENTS: Pick<
  UserProfileRecord,
  "plan_type" | "storage_limit_gb" | "ai_daily_credits" | "ai_credits_max"
> = {
  plan_type: "FREE",
  storage_limit_gb: 10,
  ai_daily_credits: 2,
  ai_credits_max: 2,
};

export class ZorviaDatabase extends Dexie {
  folders!: Table<FolderRecord, string>;
  notebooks!: Table<NotebookRecord, string>;
  pages!: Table<PageRecord, string>;
  strokes!: Table<StrokeRecord, string>;
  pdfDocuments!: Table<PdfDocumentRecord, string>;
  colorPalettes!: Table<ColorPaletteRecord, string>;
  favoriteColors!: Table<FavoriteColorRecord, string>;
  audioRecordings!: Table<AudioRecordingRecord, string>;
  userProfile!: Table<UserProfileRecord, string>;

  constructor() {
    super("ZorviaNotesDB");
    this.version(1).stores({
      folders: "id, name, parentId, createdAt, updatedAt",
      notebooks:
        "id, title, folderId, isFavorite, isTrashed, createdAt, updatedAt",
      pages: "id, notebookId, pageNumber, createdAt, updatedAt",
      strokes: "id, pageId, notebookId, brushId, createdAt",
      audioRecordings: "id, notebookId, pageId, createdAt",
      userProfile: "id, authMode, email, updatedAt",
    });

    this.version(2)
      .stores({
        folders: "id, name, parentId, sortOrder, createdAt, updatedAt",
        notebooks:
          "id, title, subjectTag, folderId, isFavorite, isTrashed, trashedAt, lastOpenedAt, createdAt, updatedAt",
        pages:
          "id, notebookId, pageNumber, isBookmarked, createdAt, updatedAt",
        strokes: "id, pageId, notebookId, brushId, createdAt",
        audioRecordings: "id, notebookId, pageId, createdAt",
        userProfile: "id, authMode, email, updatedAt",
      })
      .upgrade(async (tx) => {
        await tx
          .table<NotebookRecord>("notebooks")
          .toCollection()
          .modify((nb) => {
            if (nb.subjectTag === undefined) nb.subjectTag = "";
            if (!nb.orientation) nb.orientation = "portrait";
            if (!nb.coverDesignId) nb.coverDesignId = "cosmic-violet";
            if (!nb.paperColor) nb.paperColor = "#FFFFFF";
            if (nb.trashedAt === undefined) {
              nb.trashedAt = nb.isTrashed ? nb.updatedAt || Date.now() : null;
            }
            if (nb.lastOpenedAt === undefined) nb.lastOpenedAt = nb.updatedAt;
          });

        await tx
          .table<PageRecord>("pages")
          .toCollection()
          .modify((page) => {
            if (!page.orientation) {
              page.orientation =
                page.width > page.height ? "landscape" : "portrait";
            }
            if (page.isBookmarked === undefined) page.isBookmarked = false;
            if (page.bookmarkLabel === undefined) page.bookmarkLabel = "";
            if (page.textContent === undefined) page.textContent = "";
          });
      });

    this.version(3).stores({
      folders: "id, name, parentId, sortOrder, createdAt, updatedAt",
      notebooks:
        "id, title, subjectTag, folderId, isFavorite, isTrashed, trashedAt, lastOpenedAt, createdAt, updatedAt",
      pages:
        "id, notebookId, pageNumber, isBookmarked, createdAt, updatedAt",
      strokes: "id, pageId, notebookId, brushId, createdAt",
      colorPalettes: "id, name, createdAt, updatedAt",
      favoriteColors: "hex, createdAt",
      audioRecordings: "id, notebookId, pageId, createdAt",
      userProfile: "id, authMode, email, updatedAt",
    });

    this.version(4)
      .stores({
        folders: "id, name, parentId, sortOrder, createdAt, updatedAt",
        notebooks:
          "id, title, subjectTag, folderId, isFavorite, isTrashed, trashedAt, lastOpenedAt, sourcePdfDocId, createdAt, updatedAt",
        pages:
          "id, notebookId, pageNumber, pageType, pdfDocId, isBookmarked, createdAt, updatedAt",
        strokes: "id, pageId, notebookId, brushId, createdAt",
        pdfDocuments: "id, notebookId, createdAt, updatedAt",
        colorPalettes: "id, name, createdAt, updatedAt",
        favoriteColors: "hex, createdAt",
        audioRecordings: "id, notebookId, pageId, createdAt",
        userProfile: "id, authMode, email, updatedAt",
      })
      .upgrade(async (tx) => {
        await tx
          .table<PageRecord>("pages")
          .toCollection()
          .modify((page) => {
            if (!page.pageType) {
              page.pageType = page.pdfBackgroundDataUrl ? "pdf" : "blank";
            }
          });
      });

    this.version(5)
      .stores({
        folders: "id, ownerUserId, name, parentId, sortOrder, createdAt, updatedAt",
        notebooks:
          "id, ownerUserId, title, subjectTag, folderId, isFavorite, isTrashed, trashedAt, lastOpenedAt, sourcePdfDocId, createdAt, updatedAt",
        pages:
          "id, ownerUserId, notebookId, pageNumber, pageType, pdfDocId, isBookmarked, createdAt, updatedAt",
        strokes: "id, ownerUserId, pageId, notebookId, brushId, createdAt",
        pdfDocuments: "id, ownerUserId, notebookId, createdAt, updatedAt",
        colorPalettes: "id, name, createdAt, updatedAt",
        favoriteColors: "hex, createdAt",
        audioRecordings: "id, ownerUserId, notebookId, pageId, createdAt",
        userProfile: "id, authMode, email, updatedAt",
      })
      .upgrade(async (tx) => {
        let inferredOwnerId = GUEST_OWNER_ID;
        try {
          const activeProfile = await tx
            .table<UserProfileRecord>("userProfile")
            .get("active_user");
          if (activeProfile && activeProfile.authMode !== "guest") {
            inferredOwnerId = resolveOwnerUserId(activeProfile);
          } else if (typeof window !== "undefined") {
            const rawSession = window.localStorage.getItem("zorvia_auth_session_v1");
            if (rawSession) {
              const s = JSON.parse(rawSession) as {
                authMode?: AuthMode;
                email?: string | null;
                googleSub?: string | null;
              };
              inferredOwnerId = resolveOwnerUserId({
                authMode: s.authMode ?? "guest",
                email: s.email ?? null,
                googleSub: s.googleSub ?? null,
              });
            }
          }
        } catch {
          inferredOwnerId = GUEST_OWNER_ID;
        }

        const tables = [
          "folders",
          "notebooks",
          "pages",
          "strokes",
          "pdfDocuments",
          "audioRecordings",
        ];
        for (const tableName of tables) {
          await tx
            .table<{ ownerUserId?: string }>(tableName)
            .toCollection()
            .modify((rec) => {
              if (!rec.ownerUserId) {
                rec.ownerUserId = inferredOwnerId;
              }
            });
        }
      });
  }
}

export const GUEST_OWNER_ID = "local_guest";
export const ACTIVE_OWNER_ID_LS_KEY = "zorvia_active_owner_id_v1";

let inMemoryOwnerUserId: string | null = null;

export function resolveOwnerUserId(
  profile?: Pick<UserProfileRecord, "authMode" | "email" | "googleSub"> | null
): string {
  if (!profile || profile.authMode === "guest") return GUEST_OWNER_ID;
  const cleanEmail = profile.email?.trim().toLowerCase();
  if (cleanEmail) return cleanEmail;
  const cleanSub = profile.googleSub?.trim();
  if (cleanSub) return `google:${cleanSub}`;
  return GUEST_OWNER_ID;
}

export function setCurrentOwnerUserId(ownerId: string | null): void {
  const normalized = ownerId?.trim().toLowerCase() || null;
  inMemoryOwnerUserId = normalized;
  if (typeof window === "undefined") return;
  try {
    if (normalized) {
      window.localStorage.setItem(ACTIVE_OWNER_ID_LS_KEY, normalized);
    } else {
      window.localStorage.removeItem(ACTIVE_OWNER_ID_LS_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getCurrentOwnerUserId(): string {
  if (inMemoryOwnerUserId) return inMemoryOwnerUserId;
  if (typeof window === "undefined") return GUEST_OWNER_ID;
  try {
    const stored = window.localStorage.getItem(ACTIVE_OWNER_ID_LS_KEY)?.trim().toLowerCase();
    if (stored) {
      inMemoryOwnerUserId = stored;
      return stored;
    }
    const rawSession = window.localStorage.getItem("zorvia_auth_session_v1");
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as {
        sessionActive?: boolean;
        explicitSignOut?: boolean;
        authMode?: AuthMode;
        email?: string | null;
        googleSub?: string | null;
      };
      if (parsed && !parsed.explicitSignOut && parsed.sessionActive) {
        const resolved = resolveOwnerUserId({
          authMode: parsed.authMode ?? "guest",
          email: parsed.email ?? null,
          googleSub: parsed.googleSub ?? null,
        });
        inMemoryOwnerUserId = resolved;
        return resolved;
      }
    }
  } catch {
    // Ignore parse/storage errors
  }
  return GUEST_OWNER_ID;
}

export function getScopedStorageKey(baseKey: string, ownerUserId?: string): string {
  const owner = (ownerUserId?.trim().toLowerCase() || getCurrentOwnerUserId()).replace(
    /[^a-z0-9@._:-]/g,
    "_"
  );
  return `${baseKey}::${owner}`;
}

export function isOwnedByCurrentUser(
  record?: { ownerUserId?: string } | null,
  ownerUserId?: string
): boolean {
  if (!record) return false;
  const target = ownerUserId?.trim().toLowerCase() || getCurrentOwnerUserId();
  return record.ownerUserId === target;
}

let dbInstance: ZorviaDatabase | null = null;

export function getZorviaDb(): ZorviaDatabase {
  if (typeof window === "undefined") {
    throw new Error("ZorviaDatabase is only available in browser contexts.");
  }
  if (!dbInstance) {
    dbInstance = new ZorviaDatabase();
  }
  return dbInstance;
}

export function buildDefaultUserProfile(
  overrides: Partial<UserProfileRecord> = {}
): UserProfileRecord {
  const now = Date.now();
  const nextMidnight = new Date();
  nextMidnight.setHours(24, 0, 0, 0);

  return {
    id: "active_user",
    authMode: "guest",
    email: null,
    displayName: "Guest Explorer",
    avatarUrl: null,
    googleDriveLinked: false,
    googleDriveEmail: null,
    googleScopes: [],
    lastCloudSyncAt: null,
    plan_type: DEFAULT_ENTITLEMENTS.plan_type,
    storage_limit_gb: DEFAULT_ENTITLEMENTS.storage_limit_gb,
    storage_used_bytes: 0,
    ai_daily_credits: DEFAULT_ENTITLEMENTS.ai_daily_credits,
    ai_credits_max: DEFAULT_ENTITLEMENTS.ai_credits_max,
    ai_credits_reset_at: nextMidnight.getTime(),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export async function getActiveUserProfile(): Promise<UserProfileRecord | null> {
  if (typeof window === "undefined") return null;
  const db = getZorviaDb();
  const profile = await db.userProfile.get("active_user");
  return profile ?? null;
}

export async function upsertActiveUserProfile(
  profile: UserProfileRecord
): Promise<UserProfileRecord> {
  const db = getZorviaDb();
  const updated = { ...profile, updatedAt: Date.now() };
  await db.userProfile.put(updated);
  return updated;
}

export async function getDashboardCounts(ownerUserId?: string): Promise<{
  allNotes: number;
  favorites: number;
  recent: number;
  trash: number;
  folders: number;
}> {
  if (typeof window === "undefined") {
    return { allNotes: 0, favorites: 0, recent: 0, trash: 0, folders: 0 };
  }
  const db = getZorviaDb();
  const ownerId = ownerUserId?.trim().toLowerCase() || getCurrentOwnerUserId();
  const [notebooks, folders] = await Promise.all([
    db.notebooks.where("ownerUserId").equals(ownerId).toArray(),
    db.folders.where("ownerUserId").equals(ownerId).count(),
  ]);

  let allNotes = 0;
  let favorites = 0;
  let trash = 0;
  let recent = 0;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const nb of notebooks) {
    if (nb.isTrashed) {
      trash += 1;
    } else {
      allNotes += 1;
      if (nb.isFavorite) favorites += 1;
      const lastTouch = nb.lastOpenedAt ?? nb.updatedAt;
      if (lastTouch >= sevenDaysAgo) recent += 1;
    }
  }

  return { allNotes, favorites, recent, trash, folders };
}
