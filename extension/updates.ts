import { compileLists, compileCosmetic, cosmeticSelectors } from "./compiler.js";

const sources = [
  "https://easylist.to/easylist/easylist.txt",
  "https://cdn.jsdelivr.net/gh/easylist-thailand/easylist-thailand@master/subscription/easylist-thailand.txt",
];
const limits = [4_000_000, 256_000];
const day = 24 * 60 * 60 * 1000;
const alarm = "update-network-lists";
type Snapshot = ReturnType<typeof parseLists>;
let bundled: string[];
let current: Snapshot | undefined;

export function parseLists(texts: string[], minimum: string[]) {
  if (!Array.isArray(texts) || texts.length !== sources.length) throw Error("Invalid filter cache");
  const versions = ["EasyList", "EasyList Thailand"].map((title, i) => {
    const text = texts[i];
    if (typeof text !== "string" || text.length > limits[i]) throw Error("Invalid filter size");
    // Bound allocations before splitting either a download or a stored snapshot.
    const maxLines = i === 0 ? 160000 : 12000;
    let lines = 0, start = 0;
    for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", start)) {
      if (++lines > maxLines || end - start > 16384) throw Error("Filter line limit exceeded");
      start = end + 1;
    }
    const header = text.slice(0, 1024).replaceAll("\r", "").split("\n");
    const version = header.find(line => line.startsWith("! Version: "))?.slice(11);
    if (!text.endsWith("\n") || header[0] !== "[Adblock Plus 2.0]" ||
        !header.includes("! Title: " + title) || !version || !/^\d{12}$/.test(version) || version < minimum[i])
      throw Error("Invalid or outdated " + title);
    return version;
  });
  const easy = texts[0].split(/\r?\n/), thai = texts[1].split(/\r?\n/);
  const result = compileLists(easy, thai);
  if (result.domains < 20000 || result.paths < 50 || result.conditions.length > 5000)
    throw Error("Incomplete or oversized filter list");
  return { cached: false, versions, cosmetic: compileCosmetic(easy, thai), rules: {
    easy: result.conditions.slice(0, result.easyCount),
    thai: result.conditions.slice(result.easyCount),
  }};
}

export function activeSnapshot() {
  return current;
}

export async function restoreLists(previousOnly = false) {
  bundled ??= await (await fetch(browser.runtime.getURL("filters/versions.json"))).json();
  current = undefined;
  for (const key of previousOnly ? ["previousLists"] : ["cachedLists", "previousLists"]) {
    const texts = (await browser.storage.local.get(key))[key];
    if (!texts) continue;
    try {
      current = parseLists(texts, bundled);
      current.cached = true;
    } catch (error) {
      console.warn(error);
      continue;
    }
    if (key === "previousLists") {
      const { previousAt = null } = await browser.storage.local.get("previousAt");
      await browser.storage.local.set({ cachedLists: texts, previousLists: null, cachedAt: previousAt, previousAt: null });
    }
    return;
  }
  if (previousOnly) await browser.storage.local.remove(["cachedLists", "previousLists", "cachedAt", "previousAt"]);
}

async function download(url: string, i: number) {
  const response = await fetch(url, {
    credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    cache: "no-cache", signal: AbortSignal.timeout(20000),
  });
  if (response.status !== 200 || !response.body) throw Error("Filter download failed");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.length;
      if (size > limits[i]) throw Error("Filter download too large");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

// Caller serializes installation with tab and site changes, never with network I/O.
export async function updateLists(enqueue: (install: () => Promise<void>) => Promise<void>, sync: () => Promise<void>) {
  const texts = await Promise.all(sources.map(download));
  await enqueue(async () => {
    const before = current;
    const minimum = before?.versions ?? bundled;
    const next = parseLists(texts, minimum);
    if (next.versions.every((v, i) => v === minimum[i])) return;
    const previousLists = (await browser.storage.local.get("cachedLists")).cachedLists ?? null;
    const { cachedAt = null } = await browser.storage.local.get("cachedAt");
    current = next;
    try {
      await sync();
      await browser.storage.local.set({ cachedLists: texts, previousLists, cachedAt: Date.now(), previousAt: cachedAt });
      next.cached = true;
    } catch (error) {
      current = before;
      await sync();
      throw error;
    }
  });
}

export function scheduleUpdates(check: () => Promise<void>) {
  async function tick() {
    const { lastListCheck = 0 } = await browser.storage.local.get("lastListCheck");
    const now = Date.now();
    const due = lastListCheck + day;
    if (due > now && due <= now + day) {
      browser.alarms.create(alarm, { when: due });
      return;
    }
    browser.alarms.create(alarm, { when: now + day });
    await browser.storage.local.set({ lastListCheck: now });
    await check();
  }
  let running: Promise<void> | undefined;
  const run = () => running ??= tick().catch(console.warn).finally(() => { running = undefined; });
  browser.alarms.onAlarm.addListener(event => {
    if (event.name === alarm) return run();
  });
  void run();
}

let packaged: Promise<ReturnType<typeof compileCosmetic>> | undefined;
export async function siteSelectors(host: string, lists: string) {
  if (!lists) return [];
  try {
    const index = current?.cosmetic ?? await (packaged ??=
      fetch(browser.runtime.getURL("filters/cosmetic.json")).then(response => response.json()));
    return cosmeticSelectors(index, host, lists);
  } catch (error) {
    packaged = undefined;
    console.warn(error);
    return [];
  }
}
