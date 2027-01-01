/** What the cache needs from a canvas, so tests can run without a browser */
type CanvasLike = Pick<HTMLCanvasElement, "width" | "height" | "isConnected">;

export interface DrawnPage<C> {
  canvas: C;
  scale: number;
}

/** Keeps the last drawn version of recent pages, up to a total number of pixels. */
export class PageCache<C extends CanvasLike> {
  /** Oldest first */
  private pages = new Map<number, DrawnPage<C>>();

  constructor(private readonly maxPixels: number) {}

  get(page: number): DrawnPage<C> | undefined {
    const drawn = this.pages.get(page);
    if (drawn) {
      this.pages.delete(page);
      this.pages.set(page, drawn);
    }
    return drawn;
  }

  set(page: number, drawn: DrawnPage<C>): void {
    const previous = this.pages.get(page);
    this.pages.delete(page);
    this.pages.set(page, drawn);
    if (previous && previous.canvas !== drawn.canvas) release(previous.canvas);

    let pixels = 0;
    for (const { canvas } of this.pages.values()) pixels += canvas.width * canvas.height;
    for (const [oldest, { canvas }] of this.pages) {
      if (pixels <= this.maxPixels) break;
      // Never the new one, or a page that is on screen
      if (oldest === page || canvas.isConnected) continue;
      pixels -= canvas.width * canvas.height;
      this.pages.delete(oldest);
      release(canvas);
    }
  }

  clear(): void {
    for (const { canvas } of this.pages.values()) release(canvas);
    this.pages.clear();
  }
}

/** Webviews free the memory of a canvas late, unless it has no size */
function release(canvas: CanvasLike): void {
  canvas.width = 0;
  canvas.height = 0;
}
