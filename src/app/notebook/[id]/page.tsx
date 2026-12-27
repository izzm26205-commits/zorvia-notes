import React, { Suspense } from "react";
import { NotebookEditorShell } from "@/components/editor/NotebookEditorShell";

export default async function NotebookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense
      fallback={
        <div className="zorvia-aura-bg min-h-screen flex items-center justify-center">
          <div className="zorvia-glass px-6 py-4 rounded-2xl text-sm font-semibold text-[var(--text-secondary)]">
            Loading notebook…
          </div>
        </div>
      }
    >
      <NotebookEditorShell notebookId={id} />
    </Suspense>
  );
}
