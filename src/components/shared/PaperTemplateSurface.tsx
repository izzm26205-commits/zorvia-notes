"use client";

import React from "react";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

interface PaperTemplateSurfaceProps {
  templateId: string;
  backgroundColor?: string;
  mini?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function PaperTemplateSurface({
  templateId,
  backgroundColor = "#FFFFFF",
  mini = false,
  className = "",
  children,
}: PaperTemplateSurfaceProps) {
  const dark = isDarkPaperColor(backgroundColor);
  const line = dark ? "rgba(196, 181, 253, 0.19)" : "rgba(100, 116, 139, 0.24)";
  const lineStrong = dark
    ? "rgba(167, 139, 250, 0.34)"
    : "rgba(79, 70, 229, 0.28)";
  const margin = dark ? "rgba(244, 114, 182, 0.35)" : "rgba(239, 68, 68, 0.36)";
  const dot = dark ? "rgba(196, 181, 253, 0.3)" : "rgba(100, 116, 139, 0.35)";

  const unit = mini ? 0.42 : 1;
  const lineGap = (n: number) => Math.max(4, Math.round(n * unit));

  const renderPattern = () => {
    switch (templateId) {
      case "blank":
        return null;

      case "lined":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                lineGap(28) - 1
              }px, ${line} ${lineGap(28) - 1}px, ${line} ${lineGap(28)}px)`,
              backgroundPositionY: mini ? "6px" : "24px",
            }}
          />
        );

      case "college-ruled":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                lineGap(22) - 1
              }px, ${line} ${lineGap(22) - 1}px, ${line} ${lineGap(22)}px)`,
              backgroundPositionY: mini ? "5px" : "22px",
            }}
          >
            <div
              className="absolute inset-y-0"
              style={{
                left: mini ? "16%" : "56px",
                width: "1px",
                backgroundColor: margin,
              }}
            />
          </div>
        );

      case "wide-ruled":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                lineGap(36) - 1
              }px, ${line} ${lineGap(36) - 1}px, ${line} ${lineGap(36)}px)`,
              backgroundPositionY: mini ? "8px" : "28px",
            }}
          >
            <div
              className="absolute inset-y-0"
              style={{
                left: mini ? "16%" : "56px",
                width: "1px",
                backgroundColor: margin,
              }}
            />
          </div>
        );

      case "dot-grid":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(${dot} ${
                mini ? "0.9px" : "1.35px"
              }, transparent ${mini ? "0.9px" : "1.35px"})`,
              backgroundSize: `${lineGap(24)}px ${lineGap(24)}px`,
              backgroundPosition: `${mini ? 4 : 12}px ${mini ? 4 : 12}px`,
            }}
          />
        );

      case "grid":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
              backgroundSize: `${lineGap(24)}px ${lineGap(24)}px`,
            }}
          />
        );

      case "math-grid": {
        const sm = lineGap(12);
        const lg = sm * 4;
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `linear-gradient(to right, ${lineStrong} 1px, transparent 1px), linear-gradient(to bottom, ${lineStrong} 1px, transparent 1px), linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
              backgroundSize: `${lg}px ${lg}px, ${lg}px ${lg}px, ${sm}px ${sm}px, ${sm}px ${sm}px`,
            }}
          />
        );
      }

      case "cornell":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex flex-col"
          >
            {/* Header bar */}
            <div
              className="shrink-0"
              style={{
                height: "13%",
                borderBottom: `1.5px solid ${lineStrong}`,
              }}
            />
            {/* Cue column + main lined area */}
            <div className="flex-1 flex min-h-0">
              <div
                style={{
                  width: "28%",
                  borderRight: `1.5px solid ${margin}`,
                }}
              />
              <div
                className="flex-1"
                style={{
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                    lineGap(26) - 1
                  }px, ${line} ${lineGap(26) - 1}px, ${line} ${lineGap(26)}px)`,
                }}
              />
            </div>
            {/* Summary footer */}
            <div
              className="shrink-0"
              style={{
                height: "17%",
                borderTop: `1.5px solid ${lineStrong}`,
              }}
            />
          </div>
        );

      case "meeting-notes":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex flex-col"
            style={{ padding: mini ? "6px" : "28px 36px" }}
          >
            <div
              style={{
                height: "14%",
                borderBottom: `1.5px solid ${lineStrong}`,
                marginBottom: mini ? "4px" : "16px",
              }}
            />
            <div
              className="flex-1"
              style={{
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                  lineGap(26) - 1
                }px, ${line} ${lineGap(26) - 1}px, ${line} ${lineGap(26)}px)`,
              }}
            />
            <div
              style={{
                height: "18%",
                marginTop: mini ? "4px" : "14px",
                border: `1px solid ${lineStrong}`,
                borderRadius: mini ? "3px" : "10px",
              }}
            />
          </div>
        );

      case "music-staff":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex flex-col justify-evenly"
            style={{ padding: mini ? "6px 5px" : "36px 40px" }}
          >
            {Array.from({ length: mini ? 5 : 8 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col"
                style={{ gap: mini ? "1.5px" : "6px" }}
              >
                {Array.from({ length: 5 }).map((__, lineIdx) => (
                  <div
                    key={lineIdx}
                    style={{ height: "1px", backgroundColor: lineStrong }}
                  />
                ))}
              </div>
            ))}
          </div>
        );

      case "checklist": {
        const rows = mini ? 7 : 18;
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex flex-col"
            style={{ padding: mini ? "6px" : "28px 34px", gap: mini ? "4px" : "14px" }}
          >
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className="flex items-center" style={{ gap: mini ? "3px" : "12px" }}>
                <div
                  className="shrink-0"
                  style={{
                    width: mini ? "5px" : "16px",
                    height: mini ? "5px" : "16px",
                    borderRadius: mini ? "1px" : "4px",
                    border: `1px solid ${lineStrong}`,
                  }}
                />
                <div
                  className="flex-1"
                  style={{ height: "1px", backgroundColor: line }}
                />
              </div>
            ))}
          </div>
        );
      }

      case "daily-planner":
        return (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none flex flex-col"
            style={{ padding: mini ? "6px" : "28px 32px", gap: mini ? "4px" : "14px" }}
          >
            <div
              style={{
                height: "12%",
                borderBottom: `1.5px solid ${lineStrong}`,
              }}
            />
            <div className="flex-1 grid grid-cols-2" style={{ gap: mini ? "4px" : "18px" }}>
              <div
                style={{
                  border: `1px solid ${line}`,
                  borderRadius: mini ? "2px" : "8px",
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                    lineGap(28) - 1
                  }px, ${line} ${lineGap(28) - 1}px, ${line} ${lineGap(28)}px)`,
                }}
              />
              <div className="flex flex-col" style={{ gap: mini ? "3px" : "12px" }}>
                <div
                  className="flex-1"
                  style={{
                    border: `1px solid ${lineStrong}`,
                    borderRadius: mini ? "2px" : "8px",
                  }}
                />
                <div
                  className="flex-1"
                  style={{
                    border: `1px solid ${line}`,
                    borderRadius: mini ? "2px" : "8px",
                  }}
                />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className={`relative isolate overflow-hidden ${className}`}
      style={{ backgroundColor }}
    >
      {renderPattern()}
      {children}
    </div>
  );
}
