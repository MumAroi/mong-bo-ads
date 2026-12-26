import { activeSnapshot, restoreLists } from "./updates.js";

type Rule = browser.declarativeNetRequest.Rule;
type Condition = Rule["condition"];
const scopeId = 10000;
let installed: { version: string; lists: string; signature: string; scopeIds: number[]; listIds: number[] } | undefined;

// Background queues all calls. Install the block list and its allow rules atomically.
// Priority 1 = lists, 2 = tab/frame exclusions, 3 = independent local fixture rules.
export async function syncFilters(sites: Map<string, Set<string>>, custom: import("./rules.js").Settings["custom"] = {}, lists = "easy,thai") {
  const dnr = browser.declarativeNetRequest;
  const tabs = sites.size ? await browser.tabs.query({ url: [...sites.keys()] }) : [];
  const groups = new Map<string, number[]>();
  const blocks = new Map<string, number[]>();
  for (const tab of tabs) {
    if (!tab.url || tab.id == null) continue;
    const url = new URL(tab.url);
    const pattern = url.protocol + "//" + url.hostname + "/*";
    const frames = sites.get(pattern);
    if (!frames) continue;
    const key = [...frames].map(pattern => new URL(pattern).hostname).sort().join(",");
    const group = groups.get(key) ?? [];
    group.push(tab.id);
    groups.set(key, group);
    const domains = custom[pattern]?.domains;
    if (domains?.length) {
      const key = domains.join(",");
      const ids = blocks.get(key) ?? [];
      ids.push(tab.id);
      blocks.set(key, ids);
    }
  }
  const signature = JSON.stringify([groups, blocks].map(map =>
    [...map].map(([key, ids]) => [key, ids.sort()]).sort()));
  const snapshot = activeSnapshot();
  const version = snapshot?.versions.join(",") ?? "bundled";
  if (signature === installed?.signature && lists === installed.lists && version === installed.version) return;

  const hasList = groups.size > 0 && lists.length > 0;
  const keepList = hasList && installed?.lists === lists && installed.version === version;
  const scope: Rule[] = [];
  if (groups.size && (hasList || blocks.size)) {
    // Every tab outside the opt-in set is exempt, including newly opened tabs.
    scope.push({
      id: scopeId, priority: 2, action: { type: "allow" },
      condition: { excludedTabIds: [...groups.values()].flat() },
    });
    for (const [key, ids] of groups) {
      scope.push({
        id: scopeId + scope.length, priority: 2, action: { type: "allow" },
        condition: { tabIds: ids, excludedInitiatorDomains: key.split(",") },
      });
    }
  }

  for (const [key, ids] of blocks) {
    scope.push({
      id: scopeId + scope.length, priority: 1, action: { type: "block" },
      condition: { tabIds: ids, requestDomains: key.split(","), excludedResourceTypes: ["main_frame"] },
    });
  }
  // Reconcile once on background startup, including upgrades from the old rule IDs.
  const removeRuleIds = installed
    ? keepList ? installed.scopeIds : [...installed.scopeIds, ...installed.listIds]
    : (await dnr.getSessionRules()).map(rule => rule.id);
  const addRules: Rule[] = [...scope];
  let listIds = keepList ? installed?.listIds ?? [] : [];
  if (hasList && !listIds.length) {
    const data: Record<string, Condition[]> = snapshot?.rules ?? await bundledRules();
    const list = lists.split(",").flatMap(name => data[name]);
    listIds = list.map((_, index) => index + 1);
    list.forEach((condition, index) => addRules.push({
      id: index + 1, priority: 1, action: { type: "block" }, condition,
    }));
  }
  if (removeRuleIds.length || addRules.length) {
    try {
      await dnr.updateSessionRules({ removeRuleIds, addRules });
    } catch (error) {
      // A cached update may first reach Firefox when an opted-in tab opens.
      if (!snapshot || !hasList || keepList || !snapshot.cached) throw error;
      await restoreLists(true);
      return syncFilters(sites, custom, lists);
    }
  }
  installed = { version, lists, signature, scopeIds: scope.map(rule => rule.id), listIds };
}

async function bundledRules() {
  const response = await fetch(browser.runtime.getURL("filters/network.json"));
  if (!response.ok) throw Error("Cannot load bundled filters");
  return response.json();
}
