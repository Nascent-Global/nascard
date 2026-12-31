import { describe, expect, it } from "vitest";
import { PageCache } from "../pageCache";

const draw = (isConnected = false) => ({
  canvas: { width: 10, height: 10, isConnected },
  scale: 1,
});

describe("PageCache", () => {
  it("drops the page that was not used for the longest time, and frees its memory", () => {
    const cache = new PageCache(200);
    const [one, two, three] = [draw(), draw(), draw()];
    cache.set(1, one);
    cache.set(2, two);
    expect(cache.get(1)).toBe(one);
    cache.set(3, three);
    expect(cache.get(2)).toBeUndefined();
    expect(two.canvas.width).toBe(0);
    expect(cache.get(1)).toBe(one);
    expect(cache.get(3)).toBe(three);
  });

  it("keeps pages on screen and the newest one, even over the limit", () => {
    const cache = new PageCache(50);
    cache.set(1, draw(true));
    cache.set(2, draw());
    expect(cache.get(1)).toBeDefined();
    expect(cache.get(2)).toBeDefined();
  });

  it("frees the old version when a page is drawn again", () => {
    const cache = new PageCache(1000);
    const old = draw(true);
    cache.set(1, old);
    cache.set(1, draw());
    expect(old.canvas.width).toBe(0);
    cache.clear();
    expect(cache.get(1)).toBeUndefined();
  });
});
