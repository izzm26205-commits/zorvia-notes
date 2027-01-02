"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  FileText,
  Folder,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { NotebookCoverArt } from "@/components/shared/NotebookCoverArt";
import { useTranslation } from "@/hooks/useTranslation";
import {
  searchWorkspace,
  type SearchResults,
} from "@/lib/db/workspaceService";
import { useAppStore } from "@/store/useAppStore";

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-violet-500/30 text-violet-900 dark:text-violet-100 rounded px-0.5 font-semibold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function SmartSearchBar() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const setActiveFolderId = useAppStore((s) => s.setActiveFolderId);

  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl + K global shortcut to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setFocused(true);
      } else if (e.key === "Escape") {
        setFocused(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Debounced instant local search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchWorkspace(q);
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const showDropdown = focused && searchQuery.trim().length > 0;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0 max-w-lg">
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          type="search"
          value={searchQuery}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            if (!val.trim()) {
              setResults(null);
              setLoading(false);
            } else {
              setLoading(true);
            }
            setFocused(true);
          }}
          placeholder={t.workspace.search.placeholder}
          className="zorvia-input w-full h-10 rounded-full ps-10 pe-16 text-xs sm:text-sm"
        />

        <div className="absolute top-1/2 -translate-y-1/2 end-2.5 flex items-center gap-1">
          {loading && (
            <Loader2 className="w-3.5 h-3.5 text-violet-500 animate-spin" />
          )}
          {searchQuery ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setResults(null);
                inputRef.current?.focus();
              }}
              aria-label={t.workspace.search.clearSearch}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 h-5 rounded-md text-[10px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              {t.workspace.search.shortcut}
            </kbd>
          )}
        </div>
      </div>

      {/* Live Categorized Dropdown */}
      {showDropdown && (
        <div className="absolute start-0 end-0 top-full mt-2 zorvia-dropdown rounded-3xl p-3 z-50 max-h-[70vh] overflow-y-auto space-y-3">
          {!results && loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
              <span>…</span>
            </div>
          ) : results && results.totalCount === 0 ? (
            <div className="py-7 text-center space-y-1 px-3">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                {t.workspace.search.noResults} &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.workspace.search.tryAnother}
              </p>
            </div>
          ) : (
            results && (
              <>
                {/* Folders Group */}
                {results.folders.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {t.workspace.search.foldersGroup}
                    </div>
                    {results.folders.map(({ folder, path }) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          setActiveFolderId(folder.id);
                          setFocused(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-violet-500/12 text-start transition-colors cursor-pointer"
                      >
                        <Folder
                          className="w-4 h-4 shrink-0"
                          style={{ color: folder.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            <HighlightText
                              text={folder.name}
                              query={searchQuery}
                            />
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">
                            {path}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Notebooks Group */}
                {results.notebooks.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {t.workspace.search.notebooksGroup}
                    </div>
                    {results.notebooks.map(({ notebook, folderName }) => (
                      <button
                        key={notebook.id}
                        type="button"
                        onClick={() => {
                          setFocused(false);
                          router.push(`/notebook/${notebook.id}`);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-3 hover:bg-violet-500/12 text-start transition-colors cursor-pointer"
                      >
                        <div className="w-7 shrink-0">
                          <NotebookCoverArt
                            coverDesignId={notebook.coverDesignId}
                            compact
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            <HighlightText
                              text={notebook.title}
                              query={searchQuery}
                            />
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1.5 truncate">
                            {notebook.subjectTag && (
                              <span className="text-violet-600 dark:text-violet-400 font-semibold">
                                <HighlightText
                                  text={notebook.subjectTag}
                                  query={searchQuery}
                                />
                              </span>
                            )}
                            {folderName && <span>· {folderName}</span>}
                            <span>
                              · {notebook.pageCount || 1}{" "}
                              {(notebook.pageCount || 1) === 1
                                ? t.workspace.pageSingle
                                : t.workspace.pagesCount}
                            </span>
                          </div>
                        </div>
                        <BookOpen className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Page Bookmarks Group */}
                {results.bookmarks.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {t.workspace.search.bookmarksGroup}
                    </div>
                    {results.bookmarks.map(({ page, notebook, label }) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          setFocused(false);
                          router.push(`/notebook/${notebook.id}?page=${page.id}`);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-violet-500/12 text-start transition-colors cursor-pointer"
                      >
                        <Bookmark className="w-4 h-4 text-amber-500 fill-amber-500/25 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            <HighlightText text={label} query={searchQuery} />
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">
                            {notebook.title} · {t.editor.pageLabel}{" "}
                            {page.pageNumber}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Text Notes Content Group */}
                {results.textNotes.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {t.workspace.search.textNotesGroup}
                    </div>
                    {results.textNotes.map(({ page, notebook, snippet }) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          setFocused(false);
                          router.push(`/notebook/${notebook.id}?page=${page.id}`);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-start gap-2.5 hover:bg-violet-500/12 text-start transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {notebook.title}{" "}
                            <span className="font-normal text-[var(--text-muted)]">
                              · {t.editor.pageLabel} {page.pageNumber}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2 leading-relaxed">
                            {snippet.before}
                            <mark className="bg-violet-500/30 text-violet-900 dark:text-violet-100 rounded px-0.5 font-semibold">
                              {snippet.match}
                            </mark>
                            {snippet.after}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
