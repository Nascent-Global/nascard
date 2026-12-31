"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import type { PDFDocumentProxy, PDFPageProxy, PDFWorker, RenderTask, TextLayer } from "pdfjs-dist";
import { LibraryError, type FileParts } from "@/lib/library/client";
import { PageCache } from "@/lib/library/pageCache";

type PdfJs = typeof import("pdfjs-dist");

/** Copied there by scripts/copy-pdfjs.ts */
const BASE = "/pdfjs/";
const PAGE_GAP = 12;
const SIDE_PADDING = 16;
const MIN_SCALE = 0.25;
const MAX_SCALE = 5;
const ZOOM_STEP = 1.2;
/** Wide windows would otherwise blow a page up to an uncomfortable size */
const MAX_FIT_WIDTH = 1100;
/** Larger canvases stay blank in some webviews */
const MAX_CANVAS_PIXELS = 16_000_000;
/** Every pixel takes 4 bytes, so this is about 200 MB, or 100 MB on a phone */
const cachePixels = () => (/Android/.test(navigator.userAgent) ? 25_000_000 : 50_000_000);

/** Small enough to show the first page quickly, and large enough to not ask too often */
const PART_BYTES = 256 * 1024;
const READ_ERROR = "This file could not be read.";

/** Pages that are passed faster than this are never drawn */
const SCROLL_DELAY_MS = 100;
/** Pages just outside the window wait for the ones inside */
const AHEAD_DELAY_MS = 150;
/** Several zoom steps in a row are drawn once */
const ZOOM_DELAY_MS = 150;

let pdfJsPromise: Promise<PdfJs> | null = null;
/** Kept for all documents, as starting one takes a moment */
let pdfWorker: PDFWorker | null = null;

/** Loaded as it is, without the bundler, so the website never downloads it. */
export function loadPdfJs(): Promise<PdfJs> {
  pdfJsPromise ??= (async () => {
    const url = `${BASE}pdf.min.mjs`;
    const pdfjs = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as PdfJs;
    pdfjs.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.min.mjs`;
    pdfWorker = new pdfjs.PDFWorker();
    if (!document.getElementById("pdf-text-layer")) {
      const link = document.createElement("link");
      link.id = "pdf-text-layer";
      link.rel = "stylesheet";
      link.href = `${BASE}text-layer.css`;
      document.head.append(link);
    }
    return pdfjs;
  })();
  // A failed load must not block the next try
  pdfJsPromise.catch(() => (pdfJsPromise = null));
  return pdfJsPromise;
}

interface PageSize {
  width: number;
  height: number;
}

function PdfPage({
  pdf,
  cache,
  number,
  scale,
  size,
  delay,
  onSize,
}: {
  pdf: PDFDocumentProxy;
  cache: PageCache<HTMLCanvasElement>;
  number: number;
  scale: number;
  size: PageSize;
  /** How long to wait before drawing it for the first time */
  delay: number;
  onSize: (number: number, size: PageSize) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  // Only the value at the start counts: a change must not restart the drawing
  const delayRef = useRef(delay);

  useLayoutEffect(() => {
    const holder = canvasRef.current;
    if (!holder) return;
    // Stretched to the new size until it is drawn again, so zooming reacts right away
    const drawn = cache.get(number);
    if (drawn && drawn.canvas.parentNode !== holder) holder.replaceChildren(drawn.canvas);
    if (drawn?.scale === scale) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const draw = async () => {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      onSize(number, page.getViewport({ scale: 1 }));
      const viewport = page.getViewport({ scale });
      const pixels = viewport.width * viewport.height;
      const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_CANVAS_PIXELS / pixels));

      const canvas = document.createElement("canvas");
      canvas.className = "size-full";
      canvas.width = Math.floor(viewport.width * density);
      canvas.height = Math.floor(viewport.height * density);
      renderTask = page.render({
        canvas,
        viewport,
        transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0],
      });
      await renderTask.promise;
      if (cancelled) return;
      holder.replaceChildren(canvas);
      cache.set(number, { canvas, scale });
    };

    const timer = setTimeout(
      () =>
        draw().catch((err) => {
          if (!cancelled) console.error(`Page ${number} could not be drawn:`, err);
        }),
      drawn ? ZOOM_DELAY_MS : delayRef.current
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      renderTask?.cancel();
    };
  }, [pdf, cache, number, scale, onSize]);

  // The selectable text follows the zoom through CSS, so once is enough
  useEffect(() => {
    let cancelled = false;
    let textLayer: TextLayer | null = null;
    let page: PDFPageProxy | null = null;

    const addText = async () => {
      const [pdfjs, loaded] = await Promise.all([loadPdfJs(), pdf.getPage(number)]);
      page = loaded;
      if (cancelled) return;
      const textContent = await page.getTextContent();
      const container = textRef.current;
      if (cancelled || !container) return;
      container.replaceChildren();
      textLayer = new pdfjs.TextLayer({
        textContentSource: textContent,
        container,
        viewport: page.getViewport({ scale: 1 }),
      });
      await textLayer.render();
    };

    const timer = setTimeout(
      () =>
        addText().catch((err) => {
          if (!cancelled) console.error(`Text of page ${number} could not be read:`, err);
        }),
      delayRef.current + SCROLL_DELAY_MS
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      textLayer?.cancel();
      // Its images and fonts; the drawn page itself stays in the cache
      page?.cleanup();
    };
  }, [pdf, number]);

  return (
    <div
      role="group"
      aria-label={`Page ${number}`}
      style={{
        width: size.width * scale,
        height: size.height * scale,
        // Read by text-layer.css to size the selectable text
        ["--total-scale-factor" as string]: scale,
        ["--scale-round-x" as string]: "1px",
        ["--scale-round-y" as string]: "1px",
      }}
      className="relative mx-auto bg-white shadow-sm"
    >
      <div ref={canvasRef} aria-hidden="true" className="absolute inset-0" />
      <div ref={textRef} className="textLayer" />
    </div>
  );
}

export default function PdfViewer({
  file,
  onError,
}: {
  file: FileParts;
  onError: (message: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [cache] = useState(() => new PageCache<HTMLCanvasElement>(cachePixels()));
  const [width, setWidth] = useState(0);
  /** Null fits the page to the window */
  const [zoom, setZoom] = useState<number | null>(null);
  const [pageDraft, setPageDraft] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let destroy = () => {};

    const open = async () => {
      const pdfjs = await loadPdfJs();
      if (cancelled) return;
      class FileRange extends pdfjs.PDFDataRangeTransport {
        constructor() {
          super(file.size, null);
        }
        requestDataRange(begin: number, end: number) {
          file.read(begin, end).then(
            (bytes) => this.onDataRange(begin, bytes),
            (err) => {
              // PDF.js would wait for this part forever
              if (!cancelled) onError(err instanceof LibraryError ? err.message : READ_ERROR);
            }
          );
        }
      }
      const task = pdfjs.getDocument({
        worker: pdfWorker ?? undefined,
        range: new FileRange(),
        rangeChunkSize: PART_BYTES,
        // Only what is on screen, not the rest of the file in the background
        disableAutoFetch: true,
        disableStream: true,
        cMapUrl: `${BASE}cmaps/`,
        iccUrl: `${BASE}iccs/`,
        standardFontDataUrl: `${BASE}standard_fonts/`,
        wasmUrl: `${BASE}wasm/`,
      });
      destroy = () => void task.destroy();
      const doc = await task.promise;
      const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (cancelled) return;
      // Most documents have one page size. The others are corrected when they come near the screen,
      // because asking every page would read the whole file.
      setSizes(Array.from({ length: doc.numPages }, () => ({ width, height })));
      setPdf(doc);
    };

    open().catch((err) => {
      if (cancelled) return;
      console.error("PDF could not be opened:", err);
      onError(
        err?.name === "PasswordException"
          ? "This PDF is protected with a password."
          : "This PDF could not be opened."
      );
    });
    return () => {
      cancelled = true;
      destroy();
      cache.clear();
    };
  }, [file, onError, cache]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /** The scale that makes a page as wide as the window */
  const fitTo = (size: PageSize | undefined) =>
    Math.max(
      MIN_SCALE,
      (Math.min(width, MAX_FIT_WIDTH) - 2 * SIDE_PADDING) / Math.max(1, size?.width ?? 1)
    );
  const scale = zoom ?? fitTo(sizes[0]);
  // A wider page in between shrinks on its own, as the zoom should not change while scrolling
  const scaleOf = (index: number) =>
    zoom === null ? Math.min(scale, fitTo(sizes[index])) : scale;

  const updateSize = useCallback((number: number, { width, height }: PageSize) => {
    setSizes((all) => {
      const known = all[number - 1];
      if (!known || (known.width === width && known.height === height)) return all;
      return all.with(number - 1, { width, height });
    });
  }, []);

  const virtualizer = useVirtualizer({
    count: pdf && width > 0 ? sizes.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => sizes[index].height * scaleOf(index),
    gap: PAGE_GAP,
    paddingStart: SIDE_PADDING,
    paddingEnd: SIDE_PADDING,
    // Drawn ahead in both directions. Enlarged pages take a lot of memory.
    overscan: scale > 2 ? 1 : 2,
  });

  const middle = (virtualizer.scrollOffset ?? 0) + (scrollRef.current?.clientHeight ?? 0) / 2;
  const pages = virtualizer.getVirtualItems();
  const { startIndex = 0, endIndex = 0 } = virtualizer.range ?? {};
  const drawDelay = (index: number) =>
    (virtualizer.isScrolling ? SCROLL_DELAY_MS : 0) +
    (index < startIndex || index > endIndex ? AHEAD_DELAY_MS : 0);
  const currentPage = (pages.findLast((item) => item.start <= middle)?.index ?? 0) + 1;

  // Keep the same spot of the same page in view when page sizes change
  const layoutRef = useRef({ scale, sizes });
  useLayoutEffect(() => {
    const element = scrollRef.current;
    const previous = layoutRef.current;
    layoutRef.current = { scale, sizes };
    if (!element || (previous.scale === scale && previous.sizes === sizes)) return;
    const page = virtualizer.getVirtualItemForOffset(element.scrollTop);
    const position = page ? (element.scrollTop - page.start) / page.size : 0;
    virtualizer.measure();
    // Once the container has its new height
    requestAnimationFrame(() => {
      const next = page && virtualizer.measurementsCache[page.index];
      if (next) element.scrollTo({ top: next.start + position * next.size });
    });
  }, [scale, sizes, virtualizer]);

  const changeZoom = useCallback(
    (factor: number) => setZoom(Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor))),
    [scale]
  );

  // The arrow and page keys should scroll without a click first
  const isReady = pdf !== null;
  useEffect(() => {
    if (isReady) scrollRef.current?.focus({ preventScroll: true });
  }, [isReady]);

  const handleKeyDown = (e: KeyboardEvent) => {
    // With Ctrl these zoom the whole app
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") changeZoom(ZOOM_STEP);
    else if (e.key === "-") changeZoom(1 / ZOOM_STEP);
    else if (e.key === "0") setZoom(null);
    else return;
    e.preventDefault();
  };

  const goToPage = () => {
    const page = Number(pageDraft);
    if (pageDraft && Number.isInteger(page) && page >= 1 && page <= sizes.length) {
      virtualizer.scrollToIndex(page - 1, { align: "start" });
    }
    setPageDraft(null);
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label="PDF"
        className="flex h-11 shrink-0 items-center justify-center gap-1 border-b border-border bg-muted px-2 text-sm tabular-nums"
      >
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            goToPage();
            scrollRef.current?.focus({ preventScroll: true });
          }}
        >
          <input
            aria-label="Page"
            inputMode="numeric"
            value={pageDraft ?? String(currentPage)}
            disabled={!isReady}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setPageDraft(e.target.value)}
            onBlur={() => setPageDraft(null)}
            className="h-7 w-12 rounded-lg border border-outline bg-card text-center outline-none focus:outline-2 focus:outline-primary"
          />
          <span className="text-muted-foreground">of {sizes.length || "…"}</span>
        </form>
        <span aria-hidden="true" className="mx-2 h-5 border-l border-border" />
        <IconButton
          size="small"
          aria-label="Zoom out"
          title="Zoom out (-)"
          disabled={!isReady}
          onClick={() => changeZoom(1 / ZOOM_STEP)}
        >
          <RemoveIcon fontSize="small" />
        </IconButton>
        <span className="w-12 text-center">{Math.round(scale * 100)}%</span>
        <IconButton
          size="small"
          aria-label="Zoom in"
          title="Zoom in (+)"
          disabled={!isReady}
          onClick={() => changeZoom(ZOOM_STEP)}
        >
          <AddIcon fontSize="small" />
        </IconButton>
        <Button
          size="small"
          title="Fit to width (0)"
          disabled={!isReady || zoom === null}
          onClick={() => setZoom(null)}
        >
          Fit
        </Button>
      </div>

      <div
        ref={scrollRef}
        role="region"
        aria-label="Document"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="relative min-h-0 flex-1 overflow-auto bg-accent outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        {!isReady && (
          <div className="loading-placeholder absolute inset-0 flex items-center justify-center">
            <CircularProgress aria-label="Loading PDF" />
          </div>
        )}
        {pdf && (
          <div
            className="relative"
            style={{
              height: virtualizer.getTotalSize(),
              minWidth:
                Math.max(0, ...pages.map((item) => sizes[item.index].width * scaleOf(item.index))) +
                2 * SIDE_PADDING,
            }}
          >
            {pages.map((item) => (
              <div
                key={item.key}
                className="absolute inset-x-0 top-0"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <PdfPage
                  pdf={pdf}
                  cache={cache}
                  number={item.index + 1}
                  scale={scaleOf(item.index)}
                  size={sizes[item.index]}
                  delay={drawDelay(item.index)}
                  onSize={updateSize}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
