import {
  getCurrentOwnerUserId,
  getZorviaDb,
  type ColorPaletteRecord,
  type FavoriteColorRecord,
  type StrokeRecord,
} from "@/lib/db/zorviaDb";
import { genId, syncStorageUsedBytes } from "@/lib/db/workspaceService";
import { normalizeHex } from "@/lib/brushes/colorUtils";
import { createIdleScheduler } from "@/lib/perf/memoryManager";

const storageSyncScheduler = createIdleScheduler(
  () => {
    syncStorageUsedBytes().catch(() => {});
  },
  { debounceMs: 3500, idleTimeoutMs: 4000 }
);

function scheduleStorageSync() {
  if (typeof window === "undefined") return;
  storageSyncScheduler.schedule();
}

// ==========================================
// VECTOR STROKE PERSISTENCE
// ==========================================

export async function getPageStrokes(pageId: string): Promise<StrokeRecord[]> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const strokes = await db.strokes
    .where("pageId")
    .equals(pageId)
    .filter((s) => (s.ownerUserId ?? ownerId) === ownerId)
    .toArray();
  return strokes.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveStroke(stroke: StrokeRecord): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  await db.transaction("rw", db.strokes, db.pages, db.notebooks, async () => {
    await db.strokes.put({ ...stroke, ownerUserId: stroke.ownerUserId || ownerId });
    await db.pages.update(stroke.pageId, { updatedAt: now });
    await db.notebooks.update(stroke.notebookId, { updatedAt: now });
  });
  scheduleStorageSync();
}

export async function applyStrokeDelta(
  pageId: string,
  notebookId: string,
  deletedIds: string[],
  upsertedStrokes: StrokeRecord[]
): Promise<void> {
  if (deletedIds.length === 0 && upsertedStrokes.length === 0) return;
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  await db.transaction("rw", db.strokes, db.pages, db.notebooks, async () => {
    if (deletedIds.length > 0) {
      await db.strokes.bulkDelete(deletedIds);
    }
    if (upsertedStrokes.length > 0) {
      await db.strokes.bulkPut(
        upsertedStrokes.map((s) => ({ ...s, ownerUserId: s.ownerUserId || ownerId }))
      );
    }
    await db.pages.update(pageId, { updatedAt: now });
    await db.notebooks.update(notebookId, { updatedAt: now });
  });
  scheduleStorageSync();
}

export async function replacePageStrokes(
  pageId: string,
  notebookId: string,
  strokes: StrokeRecord[]
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  await db.transaction("rw", db.strokes, db.pages, db.notebooks, async () => {
    await db.strokes.where("pageId").equals(pageId).delete();
    if (strokes.length > 0) {
      await db.strokes.bulkPut(
        strokes.map((s) => ({ ...s, ownerUserId: s.ownerUserId || ownerId }))
      );
    }
    await db.pages.update(pageId, { updatedAt: now });
    await db.notebooks.update(notebookId, { updatedAt: now });
  });
  scheduleStorageSync();
}

export async function clearPageStrokes(
  pageId: string,
  notebookId: string
): Promise<void> {
  await replacePageStrokes(pageId, notebookId, []);
}

// ==========================================
// FAVORITE COLORS & UNLIMITED CUSTOM PALETTES
// ==========================================

export async function toggleFavoriteColor(rawHex: string): Promise<boolean> {
  const hex = normalizeHex(rawHex);
  if (!hex) return false;
  const db = getZorviaDb();
  const existing = await db.favoriteColors.get(hex);
  if (existing) {
    await db.favoriteColors.delete(hex);
    return false;
  }
  const rec: FavoriteColorRecord = { hex, createdAt: Date.now() };
  await db.favoriteColors.put(rec);
  return true;
}

export async function createColorPalette(
  name: string,
  initialColors: string[] = []
): Promise<ColorPaletteRecord> {
  const db = getZorviaDb();
  const now = Date.now();
  const cleanColors = Array.from(
    new Set(
      initialColors
        .map((c) => normalizeHex(c))
        .filter((c): c is string => Boolean(c))
    )
  );
  const palette: ColorPaletteRecord = {
    id: genId("pal"),
    name: name.trim() || "Untitled Palette",
    colors: cleanColors,
    createdAt: now,
    updatedAt: now,
  };
  await db.colorPalettes.put(palette);
  return palette;
}

export async function renameColorPalette(
  id: string,
  name: string
): Promise<void> {
  const db = getZorviaDb();
  const trimmed = name.trim();
  if (!trimmed) return;
  await db.colorPalettes.update(id, { name: trimmed, updatedAt: Date.now() });
}

export async function deleteColorPalette(id: string): Promise<void> {
  const db = getZorviaDb();
  await db.colorPalettes.delete(id);
}

export async function addColorToPalette(
  paletteId: string,
  rawHex: string
): Promise<void> {
  const hex = normalizeHex(rawHex);
  if (!hex) return;
  const db = getZorviaDb();
  const palette = await db.colorPalettes.get(paletteId);
  if (!palette) return;
  if (palette.colors.includes(hex)) return;
  await db.colorPalettes.update(paletteId, {
    colors: [...palette.colors, hex],
    updatedAt: Date.now(),
  });
}

export async function removeColorFromPalette(
  paletteId: string,
  rawHex: string
): Promise<void> {
  const hex = normalizeHex(rawHex);
  if (!hex) return;
  const db = getZorviaDb();
  const palette = await db.colorPalettes.get(paletteId);
  if (!palette) return;
  await db.colorPalettes.update(paletteId, {
    colors: palette.colors.filter((c) => c.toUpperCase() !== hex),
    updatedAt: Date.now(),
  });
}
