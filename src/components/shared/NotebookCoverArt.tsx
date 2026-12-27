"use client";

import React from "react";
import { getCoverById } from "@/lib/covers/notebookCovers";
import type { PageOrientation } from "@/lib/db/zorviaDb";

interface NotebookCoverArtProps {
  coverDesignId?: string;
  title?: string;
  subjectTag?: string;
  orientation?: PageOrientation;
  compact?: boolean;
  className?: string;
}

export function NotebookCoverArt({
  coverDesignId,
  title = "",
  subjectTag = "",
  orientation = "portrait",
  compact = false,
  className = "",
}: NotebookCoverArtProps) {
  const cover = getCoverById(coverDesignId);

  const patternStyle: React.CSSProperties = (() => {
    switch (cover.pattern) {
      case "dots":
        return {
          backgroundImage: `radial-gradient(${cover.accentColor}33 1.2px, transparent 1.2px)`,
          backgroundSize: "14px 14px",
        };
      case "grid":
        return {
          backgroundImage: `linear-gradient(${cover.accentColor}28 1px, transparent 1px), linear-gradient(90deg, ${cover.accentColor}28 1px, transparent 1px)`,
          backgroundSize: compact ? "10px 10px" : "18px 18px",
        };
      case "blueprint":
        return {
          backgroundImage: `linear-gradient(${cover.accentColor}30 1px, transparent 1px), linear-gradient(90deg, ${cover.accentColor}30 1px, transparent 1px), linear-gradient(${cover.accentColor}16 1px, transparent 1px), linear-gradient(90deg, ${cover.accentColor}16 1px, transparent 1px)`,
          backgroundSize: compact
            ? "16px 16px, 16px 16px, 4px 4px, 4px 4px"
            : "28px 28px, 28px 28px, 7px 7px, 7px 7px",
        };
      case "leather":
        return {
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0), radial-gradient(rgba(0,0,0,0.18) 1px, transparent 0)",
          backgroundSize: "6px 6px, 7px 7px",
          backgroundPosition: "0 0, 3px 3px",
        };
      case "linen":
        return {
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.06) 0px, rgba(0,0,0,0.06) 1px, transparent 1px, transparent 4px)",
        };
      default:
        return {};
    }
  })();

  const aspectClass =
    orientation === "landscape" ? "aspect-[4/3]" : "aspect-[3/4]";

  return (
    <div
      className={`relative overflow-hidden select-none shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] ${
        compact ? "rounded-lg" : "rounded-r-2xl rounded-l-md"
      } ${aspectClass} ${className}`}
      style={{ background: cover.backgroundCss }}
    >
      {/* Subtle tactile pattern overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={patternStyle}
      />

      {/* Realistic Left Spine Binding */}
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 start-0 ${
          compact ? "w-2" : "w-3.5 sm:w-4"
        } shadow-[inset_-1px_0_0_rgba(255,255,255,0.22),2px_0_8px_rgba(0,0,0,0.25)]`}
        style={{ backgroundColor: cover.spineColor }}
      />

      {/* Elastic strap accent on leather covers */}
      {cover.category === "leather" && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-2.5 start-5 rounded-md border border-dashed pointer-events-none opacity-45"
            style={{ borderColor: cover.accentColor }}
          />
          {!compact && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 end-3.5 w-2.5 shadow-[inset_1px_0_2px_rgba(255,255,255,0.18),0_0_6px_rgba(0,0,0,0.35)]"
              style={{ backgroundColor: cover.spineColor }}
            />
          )}
        </>
      )}

      {/* Glass diagonal sheen */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(125deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.03) 34%, transparent 55%, rgba(0,0,0,0.16) 100%)",
        }}
      />

      {/* Label Plate */}
      {!compact && (
        <div
          className={`relative z-10 h-full flex flex-col justify-between ${
            orientation === "landscape" ? "p-3 ps-6" : "p-3.5 ps-7"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            {subjectTag ? (
              <span
                className="inline-block max-w-full truncate px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider backdrop-blur-sm border"
                style={{
                  color: cover.textColor,
                  borderColor: `${cover.accentColor}55`,
                  backgroundColor: "rgba(0,0,0,0.18)",
                }}
              >
                {subjectTag}
              </span>
            ) : (
              <span
                className="w-6 h-1 rounded-full opacity-70 mt-1"
                style={{ backgroundColor: cover.accentColor }}
              />
            )}
          </div>

          <div
            className="rounded-xl p-2.5 backdrop-blur-[2px] border"
            style={{
              backgroundColor:
                cover.id === "frost-minimal" || cover.id === "blush-ceramic"
                  ? "rgba(255,255,255,0.68)"
                  : "rgba(0,0,0,0.22)",
              borderColor: `${cover.accentColor}40`,
            }}
          >
            <div
              className="text-xs font-extrabold leading-snug line-clamp-2 break-words"
              style={{ color: cover.textColor }}
            >
              {title || "Zorvia"}
            </div>
            <div
              className="mt-1 h-0.5 w-8 rounded-full opacity-80"
              style={{ backgroundColor: cover.accentColor }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
