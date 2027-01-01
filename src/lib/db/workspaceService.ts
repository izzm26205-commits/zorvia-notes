import {
  getCurrentOwnerUserId,
  getZorviaDb,
  TRASH_RETENTION_DAYS,
  TRASH_RETENTION_MS,
  type FolderRecord,
  type NotebookRecord,
  type PageOrientation,
  type PageRecord,
  type PageType,
  type PdfDocumentRecord,
} from "@/lib/db/zorviaDb";
import { getCoverById } from "@/lib/covers/notebookCovers";
import { getPageDimensions } from "@/lib/templates/paperTemplates";

export function genId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// ==========================================
// FOLDER HELPERS & CRUD
// ==========================================

export function getFolderBreadcrumbs(
  folderId: string | null,
  folders: FolderRecord[]
): FolderRecord[] {
  if (!folderId) return [];
  const map = new Map(folders.map((f) => [f.id, f]));
  const chain: FolderRecord[] = [];
  const visited = new Set<string>();
  let current: FolderRecord | undefined = map.get(folderId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentId ? map.get(current.parentId) : undefined;
  }
  return chain;
}

export function getFolderDescendantIds(
  rootId: string,
  folders: FolderRecord[]
): Set<string> {
  const result = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const f of folders) {
      if (f.parentId === id && !result.has(f.id)) {
        result.add(f.id);
        stack.push(f.id);
      }
    }
  }
  return result;
}

export function wouldCreateFolderCycle(
  folderId: string,
  targetParentId: string | null,
  folders: FolderRecord[]
): boolean {
  if (!targetParentId) return false;
  if (folderId === targetParentId) return true;
  const descendants = getFolderDescendantIds(folderId, folders);
  return descendants.has(targetParentId);
}

export async function createFolder(input: {
  name: string;
  color: string;
  icon?: string;
  parentId?: string | null;
}): Promise<FolderRecord> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  const siblings = await db.folders
    .where("ownerUserId")
    .equals(ownerId)
    .filter((f) => f.parentId === (input.parentId ?? null))
    .toArray();
  const folder: FolderRecord = {
    id: genId("fld"),
    ownerUserId: ownerId,
    name: input.name.trim(),
    color: input.color,
    icon: input.icon ?? "folder",
    parentId: input.parentId ?? null,
    sortOrder: siblings.length,
    createdAt: now,
    updatedAt: now,
  };
  await db.folders.put(folder);
  return folder;
}

export async function updateFolder(
  id: string,
  patch: Partial<Pick<FolderRecord, "name" | "color" | "icon" | "parentId">>
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const existing = await db.folders.get(id);
  if (!existing || (existing.ownerUserId && existing.ownerUserId !== ownerId)) return;

  if (patch.parentId !== undefined && patch.parentId !== existing.parentId) {
    const allFolders = await db.folders.where("ownerUserId").equals(ownerId).toArray();
    if (wouldCreateFolderCycle(id, patch.parentId, allFolders)) {
      throw new Error("Cannot move a folder inside itself or its subfolder.");
    }
  }

  await db.folders.update(id, {
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    updatedAt: Date.now(),
  });
}

export async function deleteFolder(
  id: string,
  mode: "trash-contents" | "move-to-parent" = "move-to-parent"
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  await db.transaction("rw", db.folders, db.notebooks, async () => {
    const folder = await db.folders.get(id);
    if (!folder || (folder.ownerUserId && folder.ownerUserId !== ownerId)) return;
    const allFolders = await db.folders.where("ownerUserId").equals(ownerId).toArray();

    if (mode === "trash-contents") {
      const descendants = getFolderDescendantIds(id, allFolders);
      descendants.add(id);
      const affectedNotebooks = await db.notebooks
        .where("ownerUserId")
        .equals(ownerId)
        .filter((nb) => nb.folderId !== null && descendants.has(nb.folderId))
        .toArray();
      await Promise.all(
        affectedNotebooks.map((nb) =>
          db.notebooks.update(nb.id, {
            isTrashed: true,
            trashedAt: now,
            folderId: null,
            updatedAt: now,
          })
        )
      );
      await db.folders.bulkDelete(Array.from(descendants));
    } else {
      const childFolders = allFolders.filter((f) => f.parentId === id);
      const childNotebooks = await db.notebooks
        .where("folderId")
        .equals(id)
        .filter((nb) => (nb.ownerUserId ?? ownerId) === ownerId)
        .toArray();
      await Promise.all([
        ...childFolders.map((cf) =>
          db.folders.update(cf.id, { parentId: folder.parentId, updatedAt: now })
        ),
        ...childNotebooks.map((nb) =>
          db.notebooks.update(nb.id, {
            folderId: folder.parentId,
            updatedAt: now,
          })
        ),
      ]);
      await db.folders.delete(id);
    }
  });
}

// ==========================================
// NOTEBOOKS CRUD & ACTIONS
// ==========================================

export async function createNotebook(input: {
  title: string;
  subjectTag?: string;
  folderId?: string | null;
  coverDesignId: string;
  templateId: string;
  paperColor?: string;
  paperSpacingMm?: number;
  paperLineOpacity?: number;
  orientation?: PageOrientation;
  initialTextContent?: string;
}): Promise<{ notebook: NotebookRecord; firstPage: PageRecord }> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  const cover = getCoverById(input.coverDesignId);
  const orientation = input.orientation ?? "landscape";
  const paperColor = input.paperColor ?? "#FFFFFF";
  const { width, height } = getPageDimensions(orientation);

  const notebookId = genId("nb");
  const pageId = genId("pg");

  const notebook: NotebookRecord = {
    id: notebookId,
    ownerUserId: ownerId,
    title: input.title.trim() || "Untitled Notebook",
    subjectTag: input.subjectTag?.trim() ?? "",
    folderId: input.folderId ?? null,
    coverColor: cover.primaryColor,
    coverTheme: cover.category,
    coverDesignId: cover.id,
    templateId: input.templateId,
    paperColor,
    paperSpacingMm: input.paperSpacingMm,
    paperLineOpacity: input.paperLineOpacity,
    orientation,
    isFavorite: false,
    isTrashed: false,
    trashedAt: null,
    lastOpenedAt: now,
    pageCount: 1,
    createdAt: now,
    updatedAt: now,
  };

  const firstPage: PageRecord = {
    id: pageId,
    ownerUserId: ownerId,
    notebookId,
    pageNumber: 1,
    templateId: input.templateId,
    backgroundColor: paperColor,
    paperSpacingMm: input.paperSpacingMm,
    paperLineOpacity: input.paperLineOpacity,
    orientation,
    width,
    height,
    isBookmarked: false,
    bookmarkLabel: "",
    textContent: input.initialTextContent ?? "",
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction("rw", db.notebooks, db.pages, async () => {
    await db.notebooks.put(notebook);
    await db.pages.put(firstPage);
  });

  await syncStorageUsedBytes();
  return { notebook, firstPage };
}

export async function createQuickNote(options: {
  locale: "en" | "ar";
  folderId?: string | null;
}): Promise<NotebookRecord> {
  const now = new Date();
  const dateStr = now.toLocaleDateString(
    options.locale === "ar" ? "ar-EG" : "en-US",
    { month: "short", day: "numeric" }
  );
  const timeStr = now.toLocaleTimeString(
    options.locale === "ar" ? "ar-EG" : "en-US",
    { hour: "2-digit", minute: "2-digit" }
  );
  const title =
    options.locale === "ar"
      ? `ملاحظة سريعة · ${dateStr} ${timeStr}`
      : `Quick Note · ${dateStr} ${timeStr}`;

  const { notebook } = await createNotebook({
    title,
    subjectTag: options.locale === "ar" ? "ملاحظة سريعة" : "Quick Note",
    folderId: options.folderId ?? null,
    coverDesignId: "cosmic-violet",
    templateId: "lined",
    paperColor: "#FAF6EE",
    orientation: "landscape",
    initialTextContent: "",
  });

  return notebook;
}

export async function updateNotebook(
  id: string,
  patch: Partial<
    Pick<
      NotebookRecord,
      | "title"
      | "subjectTag"
      | "folderId"
      | "coverDesignId"
      | "templateId"
      | "paperColor"
      | "paperSpacingMm"
      | "paperLineOpacity"
      | "orientation"
      | "isFavorite"
      | "sourcePdfDocId"
      | "lastActivePageId"
      | "lastZoom"
      | "lastPanX"
      | "lastPanY"
      | "lastPdfWorkspaceMode"
      | "lastSplitZoom"
      | "lastSplitPanX"
      | "lastSplitPanY"
      | "lastSplitRatio"
      | "lastSplitSwapped"
    >
  >
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const existing = await db.notebooks.get(id);
  if (!existing || (existing.ownerUserId && existing.ownerUserId !== ownerId)) return;

  const updates: Partial<NotebookRecord> = {
    ...patch,
    updatedAt: Date.now(),
  };

  if (patch.coverDesignId) {
    const cover = getCoverById(patch.coverDesignId);
    updates.coverColor = cover.primaryColor;
    updates.coverTheme = cover.category;
  }

  await db.notebooks.update(id, updates);
}

export async function toggleNotebookFavorite(id: string): Promise<boolean> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return false;
  const next = !nb.isFavorite;
  await db.notebooks.update(id, { isFavorite: next, updatedAt: Date.now() });
  return next;
}

export async function touchNotebookOpened(id: string): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  await db.notebooks.update(id, { lastOpenedAt: Date.now() });
}

export async function saveNotebookViewState(
  id: string,
  state: {
    lastActivePageId?: string;
    lastZoom?: number;
    lastPanX?: number;
    lastPanY?: number;
    lastPdfWorkspaceMode?: NotebookRecord["lastPdfWorkspaceMode"];
    lastSplitZoom?: number;
    lastSplitPanX?: number;
    lastSplitPanY?: number;
    lastSplitRatio?: number;
    lastSplitSwapped?: boolean;
  }
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  await db.notebooks.update(id, state);
}

export async function moveNotebookToFolder(
  id: string,
  folderId: string | null
): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  await db.notebooks.update(id, {
    folderId,
    isTrashed: false,
    trashedAt: null,
    updatedAt: Date.now(),
  });
}

export async function duplicateNotebook(
  id: string,
  copySuffix = "(Copy)"
): Promise<NotebookRecord | null> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const source = await db.notebooks.get(id);
  if (!source || (source.ownerUserId && source.ownerUserId !== ownerId)) return null;

  const now = Date.now();
  const newNotebookId = genId("nb");
  const pages = await db.pages
    .where("notebookId")
    .equals(id)
    .sortBy("pageNumber");
  const strokes = await db.strokes.where("notebookId").equals(id).toArray();
  const pdfDocs = await db.pdfDocuments.where("notebookId").equals(id).toArray();

  const pdfIdMap = new Map<string, string>();
  const clonedPdfDocs: PdfDocumentRecord[] = pdfDocs.map((doc) => {
    const newPdfId = genId("pdf");
    pdfIdMap.set(doc.id, newPdfId);
    return {
      ...doc,
      id: newPdfId,
      ownerUserId: ownerId,
      notebookId: newNotebookId,
      createdAt: now,
      updatedAt: now,
    };
  });

  const pageIdMap = new Map<string, string>();
  const clonedPages: PageRecord[] = pages.map((pg, idx) => {
    const newPgId = genId("pg");
    pageIdMap.set(pg.id, newPgId);
    return {
      ...pg,
      id: newPgId,
      ownerUserId: ownerId,
      notebookId: newNotebookId,
      pdfDocId: pg.pdfDocId ? (pdfIdMap.get(pg.pdfDocId) ?? pg.pdfDocId) : undefined,
      pageNumber: idx + 1,
      createdAt: now,
      updatedAt: now,
    };
  });

  const clonedStrokes = strokes
    .filter((s) => pageIdMap.has(s.pageId))
    .map((s) => ({
      ...s,
      id: genId("str"),
      ownerUserId: ownerId,
      pageId: pageIdMap.get(s.pageId)!,
      notebookId: newNotebookId,
      createdAt: now,
    }));

  const clonedNotebook: NotebookRecord = {
    ...source,
    id: newNotebookId,
    ownerUserId: ownerId,
    title: `${source.title} ${copySuffix}`,
    sourcePdfDocId: source.sourcePdfDocId
      ? (pdfIdMap.get(source.sourcePdfDocId) ?? undefined)
      : undefined,
    lastActivePageId: source.lastActivePageId
      ? pageIdMap.get(source.lastActivePageId)
      : clonedPages[0]?.id,
    isFavorite: false,
    isTrashed: false,
    trashedAt: null,
    pageCount: clonedPages.length || 1,
    lastOpenedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction(
    "rw",
    db.notebooks,
    db.pages,
    db.strokes,
    db.pdfDocuments,
    async () => {
      await db.notebooks.put(clonedNotebook);
      if (clonedPdfDocs.length > 0) {
        await db.pdfDocuments.bulkPut(clonedPdfDocs);
      }
      if (clonedPages.length > 0) {
        await db.pages.bulkPut(clonedPages);
      } else {
        const { width, height } = getPageDimensions(
          clonedNotebook.orientation ?? "landscape"
        );
        await db.pages.put({
          id: genId("pg"),
          ownerUserId: ownerId,
          notebookId: newNotebookId,
          pageNumber: 1,
          pageType: "blank",
          templateId: clonedNotebook.templateId,
          backgroundColor: clonedNotebook.paperColor ?? "#FFFFFF",
          paperSpacingMm: clonedNotebook.paperSpacingMm,
          paperLineOpacity: clonedNotebook.paperLineOpacity,
          orientation: clonedNotebook.orientation ?? "landscape",
          width,
          height,
          isBookmarked: false,
          bookmarkLabel: "",
          textContent: "",
          createdAt: now,
          updatedAt: now,
        });
      }
      if (clonedStrokes.length > 0) {
        await db.strokes.bulkPut(clonedStrokes);
      }
    }
  );

  await syncStorageUsedBytes();
  return clonedNotebook;
}

export async function trashNotebook(id: string): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  const now = Date.now();
  await db.notebooks.update(id, {
    isTrashed: true,
    trashedAt: now,
    updatedAt: now,
  });
}

export async function restoreNotebook(id: string): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  let targetFolderId = nb.folderId;
  if (targetFolderId) {
    const folder = await db.folders.get(targetFolderId);
    if (!folder || (folder.ownerUserId && folder.ownerUserId !== ownerId)) targetFolderId = null;
  }
  await db.notebooks.update(id, {
    isTrashed: false,
    trashedAt: null,
    folderId: targetFolderId,
    updatedAt: Date.now(),
  });
}

export async function deleteNotebookPermanently(id: string): Promise<void> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(id);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return;
  await db.transaction(
    "rw",
    [db.notebooks, db.pages, db.strokes, db.pdfDocuments, db.audioRecordings],
    async () => {
      await db.pages.where("notebookId").equals(id).delete();
      await db.strokes.where("notebookId").equals(id).delete();
      await db.pdfDocuments.where("notebookId").equals(id).delete();
      await db.audioRecordings.where("notebookId").equals(id).delete();
      await db.notebooks.delete(id);
    }
  );
  await syncStorageUsedBytes();
}

export async function emptyTrash(): Promise<number> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const trashed = await db.notebooks
    .where("ownerUserId")
    .equals(ownerId)
    .filter((nb) => nb.isTrashed)
    .toArray();
  for (const nb of trashed) {
    await deleteNotebookPermanently(nb.id);
  }
  return trashed.length;
}

export async function purgeExpiredTrash(): Promise<number> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const cutoff = Date.now() - TRASH_RETENTION_MS;
  const expired = await db.notebooks
    .where("ownerUserId")
    .equals(ownerId)
    .filter(
      (nb) =>
        nb.isTrashed &&
        typeof nb.trashedAt === "number" &&
        nb.trashedAt > 0 &&
        nb.trashedAt <= cutoff
    )
    .toArray();
  for (const nb of expired) {
    await deleteNotebookPermanently(nb.id);
  }
  return expired.length;
}

export function getTrashDaysRemaining(trashedAt?: number | null): number {
  if (!trashedAt) return TRASH_RETENTION_DAYS;
  const elapsed = Date.now() - trashedAt;
  const remaining = Math.ceil(
    (TRASH_RETENTION_MS - elapsed) / (24 * 60 * 60 * 1000)
  );
  return Math.max(0, Math.min(TRASH_RETENTION_DAYS, remaining));
}

// ==========================================
// MULTI-PAGE MANAGEMENT
// ==========================================

export async function getNotebookPages(
  notebookId: string
): Promise<PageRecord[]> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const nb = await db.notebooks.get(notebookId);
  if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) return [];
  const pages = await db.pages
    .where("notebookId")
    .equals(notebookId)
    .sortBy("pageNumber");
  return pages;
}

export async function createPage(input: {
  notebookId: string;
  pageType?: PageType;
  pdfDocId?: string;
  pdfSourcePageNumber?: number;
  pdfRotation?: number;
  pdfBackgroundDataUrl?: string;
  templateId?: string;
  backgroundColor?: string;
  paperSpacingMm?: number;
  paperLineOpacity?: number;
  orientation?: PageOrientation;
  width?: number;
  height?: number;
  insertAfterPageNumber?: number;
}): Promise<PageRecord> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();

  let createdPage!: PageRecord;

  await db.transaction("rw", db.notebooks, db.pages, async () => {
    const nb = await db.notebooks.get(input.notebookId);
    if (!nb || (nb.ownerUserId && nb.ownerUserId !== ownerId)) {
      throw new Error("Notebook not found");
    }

    const existingPages = await db.pages
      .where("notebookId")
      .equals(input.notebookId)
      .sortBy("pageNumber");

    const orientation = input.orientation ?? nb.orientation ?? "landscape";
    const dims = getPageDimensions(orientation);
    const width = input.width ?? dims.width;
    const height = input.height ?? dims.height;
    const insertIndex =
      input.insertAfterPageNumber !== undefined
        ? Math.min(
            Math.max(0, input.insertAfterPageNumber),
            existingPages.length
          )
        : existingPages.length;

    const resolvedType: PageType =
      input.pageType ?? (input.pdfDocId || input.pdfBackgroundDataUrl ? "pdf" : "blank");

    createdPage = {
      id: genId("pg"),
      ownerUserId: ownerId,
      notebookId: input.notebookId,
      pageNumber: insertIndex + 1,
      pageType: resolvedType,
      pdfDocId: input.pdfDocId,
      pdfSourcePageNumber: input.pdfSourcePageNumber,
      pdfRotation: input.pdfRotation,
      pdfBackgroundDataUrl: input.pdfBackgroundDataUrl,
      templateId: input.templateId ?? (resolvedType === "blank" ? "lined" : "blank"),
      backgroundColor:
        input.backgroundColor ??
        (resolvedType === "pdf" ? "#FFFFFF" : nb.paperColor ?? "#FFFFFF"),
      paperSpacingMm: input.paperSpacingMm ?? nb.paperSpacingMm,
      paperLineOpacity: input.paperLineOpacity ?? nb.paperLineOpacity,
      orientation,
      width,
      height,
      isBookmarked: false,
      bookmarkLabel: "",
      textContent: "",
      createdAt: now,
      updatedAt: now,
    };

    const reordered = [
      ...existingPages.slice(0, insertIndex),
      createdPage,
      ...existingPages.slice(insertIndex),
    ];

    await Promise.all(
      reordered.map((pg, idx) =>
        db.pages.put({ ...pg, pageNumber: idx + 1 })
      )
    );

    await db.notebooks.update(input.notebookId, {
      pageCount: reordered.length,
      updatedAt: now,
    });
  });

  await syncStorageUsedBytes();
  return createdPage;
}

export async function updatePage(
  pageId: string,
  patch: Partial<
    Pick<
      PageRecord,
      | "pageType"
      | "pdfDocId"
      | "pdfSourcePageNumber"
      | "pdfRotation"
      | "pdfWorkspaceMode"
      | "pdfMarginEnabled"
      | "pdfMarginColor"
      | "pdfMarginPattern"
      | "pdfMarginSideWidth"
      | "pdfMarginBottomHeight"
      | "templateId"
      | "backgroundColor"
      | "paperSpacingMm"
      | "paperLineOpacity"
      | "orientation"
      | "width"
      | "height"
      | "isBookmarked"
      | "bookmarkLabel"
      | "textContent"
      | "stamps" | "textBoxes" | "shapes" | "pdfBackgroundDataUrl"
    >
  >
): Promise<void> {
  const db = getZorviaDb();
  const page = await db.pages.get(pageId);
  if (!page) return;
  const now = Date.now();
  const updates: Partial<PageRecord> = {
    ...patch,
    updatedAt: now,
  };
  if (patch.orientation && patch.width === undefined && patch.height === undefined) {
    const dims = getPageDimensions(patch.orientation);
    updates.width = dims.width;
    updates.height = dims.height;
  }
  await db.pages.update(pageId, updates);
  await db.notebooks.update(page.notebookId, { updatedAt: now });
  await syncStorageUsedBytes();
}

export async function applyPaperSettingsToAllPages(
  notebookId: string,
  patch: Partial<
    Pick<
      PageRecord,
      | "templateId"
      | "backgroundColor"
      | "paperSpacingMm"
      | "paperLineOpacity"
      | "orientation"
    >
  >
): Promise<void> {
  const db = getZorviaDb();
  const now = Date.now();
  await db.transaction("rw", db.notebooks, db.pages, async () => {
    const pages = await db.pages
      .where("notebookId")
      .equals(notebookId)
      .toArray();
    const dims = patch.orientation
      ? getPageDimensions(patch.orientation)
      : null;

    await Promise.all(
      pages.map((pg) =>
        db.pages.update(pg.id, {
          ...patch,
          ...(dims ? { width: dims.width, height: dims.height } : {}),
          updatedAt: now,
        })
      )
    );

    const nbUpdates: Partial<NotebookRecord> = { updatedAt: now };
    if (patch.templateId !== undefined) nbUpdates.templateId = patch.templateId;
    if (patch.backgroundColor !== undefined)
      nbUpdates.paperColor = patch.backgroundColor;
    if (patch.paperSpacingMm !== undefined)
      nbUpdates.paperSpacingMm = patch.paperSpacingMm;
    if (patch.paperLineOpacity !== undefined)
      nbUpdates.paperLineOpacity = patch.paperLineOpacity;
    if (patch.orientation !== undefined)
      nbUpdates.orientation = patch.orientation;

    await db.notebooks.update(notebookId, nbUpdates);
  });
  await syncStorageUsedBytes();
}

export async function applyPdfMarginSettingsToAllPdfPages(
  notebookId: string,
  patch: Partial<
    Pick<
      PageRecord,
      | "pdfWorkspaceMode"
      | "pdfMarginEnabled"
      | "pdfMarginColor"
      | "pdfMarginPattern"
      | "pdfMarginSideWidth"
      | "pdfMarginBottomHeight"
    >
  >
): Promise<number> {
  const db = getZorviaDb();
  const now = Date.now();
  let count = 0;
  await db.transaction("rw", db.notebooks, db.pages, async () => {
    const pages = await db.pages
      .where("notebookId")
      .equals(notebookId)
      .toArray();
    const pdfPages = pages.filter(
      (pg) => pg.pageType === "pdf" || Boolean(pg.pdfDocId) || Boolean(pg.pdfBackgroundDataUrl)
    );
    count = pdfPages.length;
    if (count > 0) {
      await db.pages.bulkPut(
        pdfPages.map((pg) => ({
          ...pg,
          ...patch,
          updatedAt: now,
        }))
      );
      await db.notebooks.update(notebookId, { updatedAt: now });
    }
  });
  return count;
}

export async function togglePageBookmark(
  pageId: string,
  label?: string
): Promise<boolean> {
  const db = getZorviaDb();
  const page = await db.pages.get(pageId);
  if (!page) return false;
  const next = !page.isBookmarked;
  await updatePage(pageId, {
    isBookmarked: next,
    bookmarkLabel: next ? (label ?? page.bookmarkLabel ?? "") : "",
  });
  return next;
}

export async function duplicatePage(pageId: string): Promise<PageRecord | null> {
  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const source = await db.pages.get(pageId);
  if (!source || (source.ownerUserId && source.ownerUserId !== ownerId)) return null;
  const now = Date.now();

  let clone!: PageRecord;
  await db.transaction("rw", db.notebooks, db.pages, db.strokes, async () => {
    const existingPages = await db.pages
      .where("notebookId")
      .equals(source.notebookId)
      .sortBy("pageNumber");
    const sourceIdx = existingPages.findIndex((p) => p.id === pageId);
    const newPageId = genId("pg");

    clone = {
      ...source,
      id: newPageId,
      ownerUserId: ownerId,
      pageNumber: sourceIdx + 2,
      createdAt: now,
      updatedAt: now,
    };

    const reordered = [
      ...existingPages.slice(0, sourceIdx + 1),
      clone,
      ...existingPages.slice(sourceIdx + 1),
    ];

    await Promise.all(
      reordered.map((pg, idx) =>
        db.pages.put({ ...pg, pageNumber: idx + 1 })
      )
    );

    const strokes = await db.strokes.where("pageId").equals(pageId).toArray();
    if (strokes.length > 0) {
      await db.strokes.bulkPut(
        strokes.map((s) => ({
          ...s,
          id: genId("str"),
          ownerUserId: ownerId,
          pageId: newPageId,
          createdAt: now,
        }))
      );
    }

    await db.notebooks.update(source.notebookId, {
      pageCount: reordered.length,
      updatedAt: now,
    });
  });

  await syncStorageUsedBytes();
  return clone;
}

export async function deletePage(pageId: string): Promise<boolean> {
  const db = getZorviaDb();
  const page = await db.pages.get(pageId);
  if (!page) return false;
  const now = Date.now();

  let deleted = false;
  await db.transaction("rw", db.notebooks, db.pages, db.strokes, async () => {
    const pages = await db.pages
      .where("notebookId")
      .equals(page.notebookId)
      .sortBy("pageNumber");
    if (pages.length <= 1) {
      return; // Always keep at least 1 page per notebook
    }

    const remaining = pages.filter((p) => p.id !== pageId);
    await db.strokes.where("pageId").equals(pageId).delete();
    await db.pages.delete(pageId);

    await Promise.all(
      remaining.map((pg, idx) =>
        db.pages.update(pg.id, { pageNumber: idx + 1 })
      )
    );
    await db.notebooks.update(page.notebookId, {
      pageCount: remaining.length,
      updatedAt: now,
    });
    deleted = true;
  });

  if (deleted) await syncStorageUsedBytes();
  return deleted;
}

export async function reorderPages(
  notebookId: string,
  orderedPageIds: string[]
): Promise<void> {
  const db = getZorviaDb();
  const now = Date.now();
  await db.transaction("rw", db.notebooks, db.pages, async () => {
    await Promise.all(
      orderedPageIds.map((pid, idx) =>
        db.pages.update(pid, { pageNumber: idx + 1, updatedAt: now })
      )
    );
    await db.notebooks.update(notebookId, { updatedAt: now });
  });
}

// ==========================================
// INSTANT LOCAL SMART SEARCH
// ==========================================

export interface SearchSnippet {
  before: string;
  match: string;
  after: string;
}

export interface SearchResults {
  folders: Array<{ folder: FolderRecord; path: string }>;
  notebooks: Array<{ notebook: NotebookRecord; folderName: string | null }>;
  bookmarks: Array<{
    page: PageRecord;
    notebook: NotebookRecord;
    label: string;
  }>;
  textNotes: Array<{
    page: PageRecord;
    notebook: NotebookRecord;
    snippet: SearchSnippet;
  }>;
  totalCount: number;
}

function buildSnippet(text: string, query: string, radius = 38): SearchSnippet {
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx === -1) {
    return {
      before: "",
      match: text.slice(0, radius * 2),
      after: text.length > radius * 2 ? "…" : "",
    };
  }
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + query.length + radius);
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, idx),
    match: text.slice(idx, idx + query.length),
    after: text.slice(idx + query.length, end) + (end < text.length ? "…" : ""),
  };
}

export async function searchWorkspace(rawQuery: string): Promise<SearchResults> {
  const query = rawQuery.trim();
  if (!query) {
    return {
      folders: [],
      notebooks: [],
      bookmarks: [],
      textNotes: [],
      totalCount: 0,
    };
  }
  const q = query.toLowerCase();
  const db = getZorviaDb();
  const [folders, notebooks, pages] = await Promise.all([
    db.folders.toArray(),
    db.notebooks.filter((nb) => !nb.isTrashed).toArray(),
    db.pages.toArray(),
  ]);

  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const nbMap = new Map(notebooks.map((nb) => [nb.id, nb]));

  const matchedFolders = folders
    .filter((f) => f.name.toLowerCase().includes(q))
    .slice(0, 8)
    .map((folder) => {
      const crumbs = getFolderBreadcrumbs(folder.id, folders);
      return {
        folder,
        path: crumbs.map((c) => c.name).join(" / "),
      };
    });

  const matchedNotebooks = notebooks
    .filter(
      (nb) =>
        nb.title.toLowerCase().includes(q) ||
        (nb.subjectTag ?? "").toLowerCase().includes(q)
    )
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, 12)
    .map((notebook) => ({
      notebook,
      folderName: notebook.folderId
        ? folderMap.get(notebook.folderId)?.name ?? null
        : null,
    }));

  const matchedBookmarks: SearchResults["bookmarks"] = [];
  const matchedTextNotes: SearchResults["textNotes"] = [];

  for (const page of pages) {
    const nb = nbMap.get(page.notebookId);
    if (!nb) continue;

    if (page.isBookmarked) {
      const label = (page.bookmarkLabel ?? "").trim();
      const pageNumToken = `page ${page.pageNumber}`;
      const arPageToken = `صفحة ${page.pageNumber}`;
      if (
        label.toLowerCase().includes(q) ||
        pageNumToken.includes(q) ||
        arPageToken.includes(q) ||
        q === "bookmark" ||
        q === "مرجعية"
      ) {
        matchedBookmarks.push({
          page,
          notebook: nb,
          label: label || `Page ${page.pageNumber}`,
        });
      }
    }

    const content = (page.textContent ?? "").trim();
    if (content && content.toLowerCase().includes(q)) {
      matchedTextNotes.push({
        page,
        notebook: nb,
        snippet: buildSnippet(content.replace(/\s+/g, " "), query),
      });
    }
  }

  const bookmarks = matchedBookmarks.slice(0, 10);
  const textNotes = matchedTextNotes.slice(0, 12);

  return {
    folders: matchedFolders,
    notebooks: matchedNotebooks,
    bookmarks,
    textNotes,
    totalCount:
      matchedFolders.length +
      matchedNotebooks.length +
      bookmarks.length +
      textNotes.length,
  };
}

// ==========================================
// LIVE STORAGE & QUOTA CALCULATION
// ==========================================

export interface StorageBreakdown {
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  foldersBytes: number;
  notebooksBytes: number;
  pagesBytes: number;
  strokesBytes: number;
  pdfBytes: number;
  audioBytes: number;
}

function estimateJsonBytes(data: unknown): number {
  try {
    return new Blob([JSON.stringify(data)]).size;
  } catch {
    return JSON.stringify(data).length * 2;
  }
}

export async function calculateStorageUsage(
  limitGb = 10,
  ownerUserId?: string
): Promise<StorageBreakdown> {
  const limitBytes = limitGb * 1024 * 1024 * 1024;
  if (typeof window === "undefined") {
    return {
      usedBytes: 0,
      limitBytes,
      percentUsed: 0,
      foldersBytes: 0,
      notebooksBytes: 0,
      pagesBytes: 0,
      strokesBytes: 0,
      pdfBytes: 0,
      audioBytes: 0,
    };
  }
  const db = getZorviaDb();
  const ownerId = ownerUserId?.trim().toLowerCase() || getCurrentOwnerUserId();
  const [folders, notebooks, pages, strokes, pdfDocs, audio] = await Promise.all([
    db.folders.where("ownerUserId").equals(ownerId).toArray(),
    db.notebooks.where("ownerUserId").equals(ownerId).toArray(),
    db.pages.where("ownerUserId").equals(ownerId).toArray(),
    db.strokes.where("ownerUserId").equals(ownerId).toArray(),
    db.pdfDocuments.where("ownerUserId").equals(ownerId).toArray(),
    db.audioRecordings.where("ownerUserId").equals(ownerId).toArray(),
  ]);

  const foldersBytes = folders.length > 0 ? estimateJsonBytes(folders) : 0;
  const notebooksBytes = notebooks.length > 0 ? estimateJsonBytes(notebooks) : 0;
  const pagesBytes = pages.length > 0 ? estimateJsonBytes(pages) : 0;
  const strokesBytes = strokes.length > 0 ? estimateJsonBytes(strokes) : 0;
  const pdfBytes = pdfDocs.reduce(
    (sum, rec) => sum + (rec.data?.size ?? rec.byteSize ?? 0),
    0
  );
  const audioBytes = audio.reduce((sum, rec) => sum + (rec.blob?.size ?? 0), 0);

  const usedBytes =
    foldersBytes +
    notebooksBytes +
    pagesBytes +
    strokesBytes +
    pdfBytes +
    audioBytes;
  const percentUsed =
    limitBytes > 0 ? Math.min(100, (usedBytes / limitBytes) * 100) : 0;

  return {
    usedBytes,
    limitBytes,
    percentUsed,
    foldersBytes,
    notebooksBytes,
    pagesBytes,
    strokesBytes,
    pdfBytes,
    audioBytes,
  };
}

export async function syncStorageUsedBytes(): Promise<number> {
  try {
    const db = getZorviaDb();
    const ownerId = getCurrentOwnerUserId();
    const profile = await db.userProfile.get("active_user");
    const limitGb = profile?.storage_limit_gb ?? 10;
    const stats = await calculateStorageUsage(limitGb, ownerId);
    if (profile) {
      await db.userProfile.update("active_user", {
        storage_used_bytes: stats.usedBytes,
        updatedAt: Date.now(),
      });
    }
    return stats.usedBytes;
  } catch {
    return 0;
  }
}

export function formatStorageBytes(
  bytes: number,
  locale: "en" | "ar" = "en"
): string {
  const safeBytes = Math.max(0, bytes);
  if (safeBytes === 0) return locale === "ar" ? "٠ ب" : "0 KB";
  const unitsEn = ["B", "KB", "MB", "GB", "TB"];
  const unitsAr = ["ب", "ك.ب", "م.ب", "ج.ب", "ت.ب"];
  const units = locale === "ar" ? unitsAr : unitsEn;
  const k = 1024;
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(safeBytes) / Math.log(k))
  );
  const value = safeBytes / Math.pow(k, i);
  const formatted =
    i === 0 ? value.toFixed(0) : value >= 100 ? value.toFixed(0) : value.toFixed(1);
  return `${formatted} ${units[i]}`;
}
