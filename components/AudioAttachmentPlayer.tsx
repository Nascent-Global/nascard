"use client";

import { useEffect, useState } from "react";
import { getMediaBlob } from "@/lib/db/database";

export default function AudioAttachmentPlayer({ mediaId }: { mediaId: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void getMediaBlob(mediaId).then((asset) => {
      if (cancelled || !asset) return;
      objectUrl = URL.createObjectURL(asset.data);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  if (!url) return null;

  return (
    <div className="mx-auto flex justify-center pt-2">
      <audio controls preload="metadata" src={url} className="h-9 max-w-full" />
    </div>
  );
}
