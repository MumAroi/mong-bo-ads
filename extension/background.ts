import { syncFilters } from "./filters.js";
import { activeSnapshot, restoreLists, scheduleUpdates, updateLists, siteSelectors } from "./updates.js";
import { type Settings, defaults, hosts, rulesFor, isAdRequest, sitePattern, allowedFrames, parseCustomRules } from "./rules.js";

let activeSites = new Map<string, Set<string>>();
let lists = "";
let debug = false;
let customRules: Settings["custom"] = {};

function allowed(topUrl: string | undefined, frameUrl: string) {
  if (!topUrl) return false;
  return activeSites.get(sitePattern(new URL(topUrl)) ?? "")?.has(sitePattern(new URL(frameUrl)) ?? "") === true;
}

async function syncSites(settings: Settings) {
  const origins = (await browser.permissions.getAll()).origins ?? [];
  const sites = allowedFrames(settings, origins);
  const matches = [...sites.keys()];
  const frames = [...new Set([...sites.values()].flatMap(set => [...set]))];
  const scripts: browser.scripting.RegisteredContentScript[] = [
    { id: "generic-video", js: ["sites/generic.js", "sites/2499hdonline.js", "core/detector.js"], matches: frames, runAt: "document_start", allFrames: true },
    { id: "ad-windows", js: ["windows.js"], matches, runAt: "document_start", world: "MAIN" },
  ];
  const ids = scripts.map(script => script.id);
  const registered = await browser.scripting.getRegisteredContentScripts({ ids });
  if (!matches.length && registered.length) {
    await browser.scripting.unregisterContentScripts({ ids: registered.map(script => script.id) });
  } else if (matches.length) {
    const exists = (script: browser.scripting.RegisteredContentScript) =>
      registered.some(current => current.id === script.id);
    const updates = scripts.filter(exists);
    const added = scripts.filter(script => !exists(script));
    if (updates.length) await browser.scripting.updateContentScripts(updates);
    if (added.length) await browser.scripting.registerContentScripts(added);
  }
  const selected = (["easy", "thai"] as const).filter(key => settings[key]).join(",");
  await syncFilters(sites, settings.custom, selected);
  lists = selected;
  debug = settings.debug;
  await browser.action.setIcon({path: settings.enabled ? "icon.svg" : "off.svg"});
  await browser.action.setTitle({title: settings.enabled ? "mong-bo-ads · เปิดอยู่" : "mong-bo-ads · ปิดอยู่"});
  customRules = settings.custom;
  activeSites = sites;
}

async function apply(settings: Settings) {
  const dnr = browser.declarativeNetRequest;
  const old = await dnr.getDynamicRules();
  await syncSites(settings);
  await dnr.updateDynamicRules({
    removeRuleIds: old.map(rule => rule.id),
    addRules: browser.runtime.getManifest().content_scripts?.some(script =>
      script.matches.some(match => match.startsWith("http://localhost/"))) ? rulesFor(settings) : [],
  });
}

async function update({ host, enabled, pattern, frame, preference }: {preference?: "easy" | "thai" | "debug"; host: string | null; enabled: boolean; pattern?: string; frame?: string}) {
  const before = await browser.storage.local.get(defaults) as Settings;
  const next = { ...before };
  if (preference) next[preference] = enabled;
  else if (pattern && frame) {
    if (!before.sites.includes(pattern) || frame === pattern || sitePattern(new URL(frame)) !== frame)
      throw Error("Invalid frame");
    if (enabled && !await browser.permissions.contains({ origins: [frame] })) throw Error("Missing frame permission");
    const frames = new Set(before.frames[pattern]);
    if (enabled) frames.add(frame);
    else frames.delete(frame);
    next.frames = { ...before.frames, [pattern]: [...frames] };
  } else if (pattern) {
    if (enabled && !await browser.permissions.contains({ origins: [pattern] })) throw Error("Missing site permission");
    const sites = new Set(before.sites);
    if (enabled) sites.add(pattern);
    else sites.delete(pattern);
    next.sites = [...sites];
  } else if (host === null) next.enabled = enabled;
  else {
    const excluded = new Set(before.excluded);
    if (enabled) excluded.delete(host);
    else excluded.add(host);
    next.excluded = [...excluded];
  }
  try {
    await apply(next);
    await browser.storage.local.set(next);
  } catch (error) {
    await apply(before);
    throw error;
  }
}

let pending = restoreLists().catch(console.warn).then(async () => {
  await apply(await browser.storage.local.get(defaults) as Settings);
});
scheduleUpdates(async () => {
  const settings = await browser.storage.local.get(defaults);
  if (!settings.enabled || (!settings.easy && !settings.thai)) return;
  let ok = false;
  try {
    await updateLists(install => {
      const task = pending.catch(console.error).then(install);
      pending = task.catch(() => {});
      return task;
    }, () => syncFilters(activeSites, customRules, lists));
    ok = true;
  } finally {
    await browser.storage.local.set({ listCheck: { at: Date.now(), ok } });
  }
});
let refreshQueued = false;
function refreshFilters() {
  if (refreshQueued) return;
  refreshQueued = true;
  pending = pending.catch(console.error).then(() => {
    refreshQueued = false;
    return syncFilters(activeSites, customRules, lists);
  });
}
browser.tabs.onUpdated.addListener((_id, changes) => {
  if (changes.url || changes.status === "loading") refreshFilters();
}, { properties: ["url", "status"] });
browser.tabs.onRemoved.addListener(refreshFilters);

browser.permissions.onRemoved.addListener(({ origins }) => {
  if (!origins?.length) return;
  pending = pending.catch(console.error).then(async () => {
    const settings = await browser.storage.local.get(defaults) as Settings;
    settings.sites = settings.sites.filter(site => !origins.includes(site));
    for (const site of Object.keys(settings.frames)) {
      if (origins.includes(site)) delete settings.frames[site];
      else settings.frames[site] = settings.frames[site].filter(frame => !origins.includes(frame));
    }
    await syncSites(settings);
    await browser.storage.local.set(settings);
  });
});
let writes = Promise.resolve();
function queueWrite(task: () => Promise<void>) {
  writes = writes.then(task).catch(console.error);
  return writes;
}

browser.tabs.onRemoved.addListener(id => {
  queueWrite(() => browser.storage.session.remove(`stats:${id}`));
});

function record(tabId: number, host: string, message: {event: string; detail?: string}) {
    const key = `stats:${tabId}`;
    const logEvent = debug;
    return queueWrite(async () => {
      const stats = (await browser.storage.session.get(key))[key] ?? {};
      const site = Object.hasOwn(stats, host) ? stats[host] :
        { detected: 0, attempts: 0, skipped: 0, ended: 0, log: [] };
      site[message.event] = (site[message.event] ?? 0) + 1;
      const detail = ["dimmed", "pointer", "click", "duration", "changed", "metadata", "overlap", "rate", "rateChanged", "seekFailed", "multiple"]
        .includes(message.detail ?? "") ? message.detail : null;
      if (logEvent) site.log.unshift({ time: Date.now(), event: message.event, detail });
      site.log.length = Math.min(site.log.length, 30);
      await browser.storage.session.set({ [key]: { ...stats, [host]: site } });
    });
}

browser.webRequest.onBeforeRequest.addListener(request => {
  if (!request.documentUrl || request.tabId < 0 ||
      !isAdRequest(new URL(request.url))) return;
  const url = new URL(request.documentUrl);
  return pending.then(async () => {
    const topUrl = request.frameId === 0 ? url.href : (await browser.tabs.get(request.tabId)).url;
    if (!topUrl || !allowed(topUrl, url.href)) return {};
    void record(request.tabId, new URL(topUrl).hostname, { event: "blocked" });
    return { cancel: true };
  });
}, { urls: ["http://*/*", "https://*/*"], types: ["xmlhttprequest"] }, ["blocking"]);

browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "listStatus" && sender.url === browser.runtime.getURL("popup.html")) {
    return pending.then(async () => {
      const { cachedAt, listCheck } = await browser.storage.local.get(["cachedAt", "listCheck"]);
      return { cached: !!activeSnapshot(), cachedAt, listCheck };
    });
  }
  if (message?.type === "frameEnabled" && sender.url && sender.tab) {
    const url = sender.url;
    const topUrl = sender.frameId === 0 ? url : sender.tab.url;
    return pending.then(async () => {
      if (!topUrl || !allowed(topUrl, url)) return false;
      const custom = customRules[sitePattern(new URL(topUrl))!]?.selectors ?? [];
      return { custom, automatic: await siteSelectors(new URL(url).hostname, lists) };
    });
  }
  const ui = ["popup.html", "settings.html"].some(page => sender.url === browser.runtime.getURL(page));
  if (message?.type === "custom" && ui) {
    const { pattern, text } = message;
    if (typeof pattern !== "string" || sitePattern(new URL(pattern)) !== pattern) return;
    pending = pending.catch(console.error).then(async () => {
      if (!activeSites.has(pattern) && !customRules[pattern] && !(await browser.storage.local.get(defaults)).sites.includes(pattern)) throw Error("Site disabled");
      const rules = parseCustomRules(text, new URL(pattern).hostname);
      const next = { ...customRules };
      if (rules.domains.length || rules.selectors.length) next[pattern] = rules;
      else delete next[pattern];
      await syncFilters(activeSites, next, lists);
      try {
        await browser.storage.local.set({ custom: next });
        customRules = next;
      } catch (error) {
        await syncFilters(activeSites, customRules, lists);
        throw error;
      }
    });
    return pending.then(() => true);
  }
  if (sender.tab?.id != null && sender.url && ["detected", "attempts", "skipped", "ended", "seek", "accelerated16", "guard", "popup"].includes(message?.event)) {
    const url = new URL(sender.url);
    const topUrl = sender.tab.url ?? sender.url;
    if (allowed(topUrl, sender.url)) return record(sender.tab.id, new URL(topUrl).hostname, message);
    if (url.hostname === "www.youtube.com" || hosts.includes(url.hostname))
      return record(sender.tab.id, url.hostname, message);
    return;
  }
  if (!ui || (message.preference !== undefined && !["easy","thai","debug"].includes(message.preference)) ||
      typeof message?.enabled !== "boolean") return;
  if (message.pattern) {
    const url = new URL(message.pattern);
    if (message.pattern !== sitePattern(url) || message.host !== url.hostname) return;
  } else if (!(message.host === null || message.host === "www.youtube.com" || hosts.includes(message.host))) return;
  pending = pending.catch(console.error).then(() => update(message));
  return pending.then(() => true);
});
