"use client";

import { useEffect, useState } from "react";
import { getMediaBlob } from "@/lib/db/database";
import type { OcclusionData } from "@/lib/db/types";
import { cn } from "@/lib/utils";

interface OcclusionCardViewProps {
  occlusion: OcclusionData;
  revealed: boolean;
  className?: string;
}

export default function OcclusionCardView({
  occlusion,
  revealed,
  className,
}: OcclusionCardViewProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;

    void getMediaBlob(occlusion.mediaId).then((asset) => {
      if (cancelled || !asset) return;
      url = URL.createObjectURL(asset.data);
      setImageUrl(url);
    });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [occlusion.mediaId]);

  if (!imageUrl) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 px-4 py-8 text-center text-xs text-muted-foreground">
        Loading occlusion image…
      </div>
    );
  }

  return (
    <div className={cn("relative mx-auto inline-block max-w-full overflow-hidden rounded-lg border border-border", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt="Image occlusion card"
        className="block max-h-[380px] w-auto max-w-full select-none object-contain"
        draggable={false}
      />

      {occlusion.boxes.map((box) => {
        const isActive = box.id === occlusion.activeBoxId;
        const shouldHide = isActive
          ? !revealed
          : occlusion.hideMode === "all";

        if (!shouldHide && !isActive) return null;

        return (
          <div
            key={box.id}
            style={{
              left: `${box.x}%`,
              top: `${box.y}%`,
              width: `${box.w}%`,
              height: `${box.h}%`,
            }}
            className={cn(
              "absolute flex items-center justify-center rounded-[2px] transition-all",
              isActive && !revealed && "border-2 border-red-600 bg-amber-400 text-xs font-bold text-slate-900 shadow-sm",
              isActive && revealed && "border-2 border-dashed border-emerald-500 bg-emerald-500/15",
              !isActive && shouldHide && "border border-slate-700 bg-slate-800/90"
            )}
          >
            {isActive && !revealed && (
              <span className="truncate px-1">{box.label ? "?" : ""}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
