"use client";

import React from "react";

interface BackOfHandEraseIconProps {
  className?: string;
}

/**
 * Distinct Back-of-Hand / Side-of-Hand wiping gesture icon
 * (angled fist/blade sweeping across a stroke with subtle erase motion arc).
 */
export function BackOfHandEraseIcon({
  className = "w-[18px] h-[18px]",
}: BackOfHandEraseIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Sweeping motion trail along the paper surface */}
      <path d="M3 19.5c3.5.7 7.5.7 11 0" opacity={0.55} />
      <path d="M16.5 19.5h4.5" strokeDasharray="2 2.2" />
      {/* Back/side-of-hand blade angled on the glass */}
      <path d="M5.5 14.5l4.8-5.6c.8-.9 2.2-1 3.1-.2l1.6 1.4 2.7-2.8c.7-.7 1.9-.7 2.6 0 .7.7.7 1.9 0 2.6l-6.4 6.5c-.9.9-2.2 1.3-3.5 1.1l-3.8-.6c-1.1-.2-1.8-1.4-1.1-2.4z" />
      {/* Knuckle ridge lines signaling the back/side of the hand */}
      <path d="M10.8 11.2l1.7 1.5" opacity={0.75} />
      <path d="M13 9.5l1.5 1.3" opacity={0.75} />
      {/* Small erase sparkle */}
      <path d="M5 6.5l1.1 1.1M7.8 5.2v1.3" opacity={0.8} />
    </svg>
  );
}
