"use client";

import { memo, useEffect, useState } from "react";
import ReactMarkdown, { type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import rehypeHighlight from "rehype-highlight";
import { getMediaBlob } from "@/lib/db/database";
import { cn } from "@/lib/utils";

function MediaImage({
  src,
  alt,
  ...rest
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const srcStr = typeof src === "string" ? src : undefined;
  const isMediaRef = Boolean(srcStr && srcStr.startsWith("nascard-media://"));
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(
    isMediaRef ? null : srcStr ?? null
  );

  useEffect(() => {
    if (!srcStr || !srcStr.startsWith("nascard-media://")) {
      setResolvedUrl(srcStr ?? null);
      return;
    }

    const mediaId = srcStr.slice("nascard-media://".length);
    let objectUrl: string | null = null;
    let cancelled = false;

    void getMediaBlob(mediaId).then((asset) => {
      if (cancelled || !asset) return;
      objectUrl = URL.createObjectURL(asset.data);
      setResolvedUrl(objectUrl);
    });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [srcStr]);

  if (!resolvedUrl) {
    return (
      <span className="inline-block rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
        {isMediaRef ? "Image not found" : alt || "image"}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={resolvedUrl} alt={alt ?? ""} {...rest} />
  );
}

type Highlight = ReturnType<typeof rehypeHighlight>;
type Node = { tagName?: string; children?: unknown[] };

const hasCodeBlock = (node: Node): boolean =>
  node.tagName === "pre" || Boolean(node.children?.some((child) => hasCodeBlock(child as Node)));

let highlight: Highlight | undefined;

/** Setting up all languages takes longer than the rest of a card, so once, and only for code. */
const highlightCode = (): Highlight => (tree, file) => {
  if (!hasCodeBlock(tree)) return;
  highlight ??= rehypeHighlight({ detect: true });
  highlight(tree, file);
};

// Outside the component, or React would see new components each time and load images again
const OPTIONS: Options = {
  remarkPlugins: [remarkGfm, remarkMath],
  rehypePlugins: [rehypeKatex, highlightCode],
  urlTransform: (url) => {
    // Allow local IndexedDB media protocol alongside safe standard schemes
    if (url.startsWith("nascard-media://")) return url;
    if (/^(https?:|mailto:|tel:|\/|#)/i.test(url)) return url;
    return "";
  },
  components: {
    a: ({ ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
    img: ({ src, alt, ...props }) => <MediaImage src={src} alt={alt} {...props} />,
  },
};

interface MarkdownContentProps {
  content: string;
  className?: string;
}

/** `memo`, because the timer of a study session draws the page around it every second. */
export default memo(function MarkdownContent({ content, className }: MarkdownContentProps) {
  if (!content.trim()) {
    return (
      <p className={cn("text-sm italic text-muted-foreground", className)}>
        Nothing to preview yet.
      </p>
    );
  }

  return (
    <div className={cn("markdown-body", className)}>
      <ReactMarkdown {...OPTIONS}>{content}</ReactMarkdown>
    </div>
  );
});
