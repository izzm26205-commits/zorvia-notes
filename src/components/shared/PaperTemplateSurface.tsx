"use client";

import React from "react";
import { PaperBackgroundLayer } from "@/components/shared/PaperBackgroundLayer";
import { getTemplateById } from "@/lib/templates/paperCatalog";

interface PaperTemplateSurfaceProps {
  templateId: string;
  backgroundColor?: string;
  spacingMm?: number;
  lineOpacity?: number;
  mini?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export function PaperTemplateSurface({
  templateId,
  backgroundColor,
  spacingMm,
  lineOpacity = 1,
  mini = false,
  className = "",
  children,
}: PaperTemplateSurfaceProps) {
  const tpl = getTemplateById(templateId);
  const resolvedBg = backgroundColor || tpl.defaultBg || "#FFFFFF";

  return (
    <div
      className={`relative isolate overflow-hidden ${className}`}
      style={{ backgroundColor: resolvedBg }}
    >
      <PaperBackgroundLayer
        templateId={templateId}
        backgroundColor={resolvedBg}
        spacingMm={spacingMm}
        lineOpacity={lineOpacity}
        mini={mini}
      />
      {children}
    </div>
  );
}
