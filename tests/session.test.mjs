import test from "node:test";
import assert from "node:assert/strict";
import { syncFilters } from "../dist/filters.js";

test("DNR keeps the list across tab changes and removes it with the last tab", async t => {
  const sites = new Map([["https://example.com/*", new Set(["https://example.com/*"])]]);
  const tabs = [{id: 1, url: "https://example.com/"}];
  const writes = [];
  let reads = 0, fail = false;
  globalThis.browser = {
    tabs: {query: async () => tabs},
    runtime: {getURL: path => path},
    declarativeNetRequest: {
      getSessionRules: async () => { reads++; return [{id: 99}]; },
      updateSessionRules: async change => {
        if (fail) throw Error("Rejected");
        writes.push(change);
      },
    },
  };
  const fetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({easy:[{requestDomains:["ads.example"]}],thai:[]});
  t.after(() => { delete globalThis.browser; globalThis.fetch = fetch; });
  await syncFilters(sites);
  assert.deepEqual(writes[0].removeRuleIds, [99]);
  assert.equal(writes[0].addRules.filter(r => r.action.type === "block").length, 1);
  assert.deepEqual(writes[0].addRules[0].condition.excludedTabIds, [1]);
  await syncFilters(sites);
  assert.equal(writes.length, 1);
  tabs.push({id: 2, url: "https://example.com/video"});
  fail = true;
  await assert.rejects(syncFilters(sites), /Rejected/);
  fail = false;
  await syncFilters(sites);
  assert.deepEqual(writes[1].addRules[0].condition.excludedTabIds, [1,2]);
  assert.ok(writes[1].addRules.every(r => r.action.type === "allow"));
  assert.ok(!writes[1].removeRuleIds.includes(1));
  tabs.reverse();
  await syncFilters(sites);
  assert.equal(writes.length, 2);
  tabs.length = 0;
  await syncFilters(sites);
  assert.deepEqual(writes[2].addRules, []);
  assert.ok(writes[2].removeRuleIds.includes(1));
  assert.equal(reads, 1);
  tabs.push({id: 3, url: "https://example.com/"});
  await syncFilters(sites, {}, "easy");
  assert.ok(writes.at(-1).addRules.some(r => r.id === 1));
  const custom = { "https://example.com/*": { domains: ["promo.example"], selectors: [] } };
  await syncFilters(sites, custom, "");
  assert.ok(writes.at(-1).removeRuleIds.includes(1));
  assert.deepEqual(writes.at(-1).addRules.filter(r => r.action.type === "block")
    .map(r => r.condition.requestDomains), [["promo.example"]]);
  await syncFilters(sites, custom, "easy");
  assert.ok(writes.at(-1).addRules.some(r => r.id === 1));
});
