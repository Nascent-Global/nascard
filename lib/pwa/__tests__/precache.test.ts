import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { buildPrecacheList, injectPrecache } from "../precache";

const ORIGIN = "https://nascard.test";
const source = readFileSync(path.resolve(__dirname, "../../../public/sw.js"), "utf8");

/** Runs the real sw.js against a small in-memory cache and a network that can be cut. */
function startWorker(files: string[], missing: string[] = []) {
  const stores = new Map<string, Map<string, Response>>();
  const handlers = new Map<string, (event: unknown) => void>();
  const network = { online: true };
  const toUrl = (key: string | Request) => new URL(typeof key === "string" ? key : key.url, ORIGIN);

  const fetchFile = async (key: string | Request) => {
    if (!network.online) throw new TypeError("offline");
    const { pathname } = toUrl(key);
    return new Response(pathname, { status: missing.includes(pathname) ? 404 : 200 });
  };
  const openCache = (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    const cache = {
      put: async (key: string | Request, res: Response) => void store.set(toUrl(key).href, res),
      match: async (key: string | Request, options?: { ignoreSearch?: boolean }) => {
        const wanted = toUrl(key);
        for (const [href, res] of store) {
          const saved = new URL(href);
          const same = options?.ignoreSearch
            ? saved.pathname === wanted.pathname
            : saved.href === wanted.href;
          if (same) return res.clone();
        }
      },
      addAll: async (requests: Request[]) => {
        for (const req of requests) {
          const res = await fetchFile(req);
          if (!res.ok) throw new TypeError("not ok");
          await cache.put(req, res);
        }
      },
    };
    return cache;
  };

  vm.runInNewContext(injectPrecache(source, "v1", buildPrecacheList(files)), {
    URL,
    Response,
    Request: class extends Request {
      constructor(url: string, init?: RequestInit) {
        super(new URL(url, ORIGIN), init);
      }
    },
    fetch: fetchFile,
    caches: {
      open: async (name: string) => openCache(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
    self: {
      location: { origin: ORIGIN },
      clients: { claim: async () => {} },
      addEventListener: (type: string, fn: (event: unknown) => void) => handlers.set(type, fn),
    },
  });

  const run = async (type: string, extra: object = {}) => {
    const waits: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    handlers.get(type)!({
      ...extra,
      waitUntil: (p: Promise<unknown>) => waits.push(p),
      respondWith: (p: Promise<Response>) => (response = p),
    });
    const res = await response;
    await Promise.all(waits);
    return res;
  };
  const get = async (url: string, mode = "cors") => {
    const res = await run("fetch", { request: { url: ORIGIN + url, method: "GET", mode } });
    return res!.text();
  };
  return { stores, network, run, get };
}

const FILES = [
  "index.html",
  "index.txt",
  "404.html",
  "study.html",
  "study.txt",
  "quiz.html",
  "sw.js",
  "vercel.svg",
  "pdfjs/pdf.min.mjs",
  "_next/static/chunks/quiz.js",
  "_next/static/media/math.woff2",
  "_next/static/media/math.ttf",
];

describe("buildPrecacheList", () => {
  it("maps exported files to URLs and leaves out what the app never loads", () => {
    expect(buildPrecacheList(FILES)).toEqual({
      pages: ["/", "/quiz", "/study"],
      assets: [
        "/_next/static/chunks/quiz.js",
        "/_next/static/media/math.woff2",
        "/index.txt",
        "/study.txt",
      ],
    });
  });

  it("fails the build when sw.js lost its placeholder", () => {
    expect(() => injectPrecache("// empty", "v1", { pages: [], assets: [] })).toThrow();
  });
});

describe("service worker", () => {
  it("opens pages that were never visited while offline", async () => {
    const sw = startWorker(FILES);
    await sw.run("install");
    sw.network.online = false;

    expect(await sw.get("/quiz", "navigate")).toBe("/quiz");
    expect(await sw.get("/study?deckId=abc", "navigate")).toBe("/study");
    expect(await sw.get("/_next/static/chunks/quiz.js")).toBe("/_next/static/chunks/quiz.js");
    expect(await sw.get("/study.txt?_rsc=1a2b")).toBe("/study.txt");
  });

  it("falls back to the start page for an unknown address", async () => {
    const sw = startWorker(FILES);
    await sw.run("install");
    sw.network.online = false;
    expect(await sw.get("/nope", "navigate")).toBe("/");
  });

  it("does not install when a file is missing, but accepts a missing page", async () => {
    await expect(startWorker(FILES, ["/index.txt"]).run("install")).rejects.toThrow();
    await startWorker(FILES, ["/quiz"]).run("install");
  });

  it("removes the files of older versions once it takes over", async () => {
    const sw = startWorker(FILES);
    sw.stores.set("nascard-offline-v3", new Map());
    await sw.run("install");
    await sw.run("activate");
    expect([...sw.stores.keys()]).toEqual(["nascard-offline-v1"]);
  });
});
