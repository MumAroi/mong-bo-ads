import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeSnapshot, restoreLists, updateLists, scheduleUpdates } from "../dist/updates.js";
import { syncFilters } from "../dist/filters.js";

const versions = JSON.parse(readFileSync("dist/filters/versions.json"));
const files = ["easylist","thai"].map(name => readFileSync("filters/" + name + ".txt","utf8"));
const newer = version => [files[0].replace(versions[0],version),files[1]];

function setup(t) {
  const state = { data: {}, remote: files, rules: [], writes: 0 };
  const fetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (url === "filters/versions.json") return Response.json(versions);
    if (url === "filters/network.json") return new Response(readFileSync("dist/filters/network.json"));
    assert.equal(options.credentials,"omit");
    assert.equal(options.referrerPolicy,"no-referrer");
    assert.equal(new URL(url).protocol,"https:");
    assert.equal(options.redirect,"error");
    if (state.offline) throw Error("offline");
    return new Response(state.remote[url.includes("jsdelivr") ? 1 : 0]);
  };
  globalThis.browser = {
    runtime: { getURL: path => path },
    tabs: { query: async () => [{id: 1,url: "https://example.org/"}] },
    storage: { local: {
      get: async key => ({ [key]: state.data[key] }),
      set: async values => {
        if (state.full) throw Error("quota");
        Object.assign(state.data, values);
      },
      remove: async keys => keys.forEach(key => delete state.data[key]),
    }},
    declarativeNetRequest: {
      getSessionRules: async () => [],
      updateSessionRules: async ({addRules}) => {
        if (state.reject) { state.reject = false; throw Error("DNR"); }
        state.rules = addRules;
        state.writes++;
      },
    },
  };
  t.after(() => { globalThis.fetch = fetch; delete globalThis.browser; });
  return state;
}

test("refresh replaces active rules, survives restart and rolls back failed updates", async t => {
  const state = setup(t);
  const sites = new Map([["https://example.org/*", new Set(["https://example.org/*"])]]);
  const sync = () => syncFilters(sites, {}, "easy");
  const update = () => updateLists(fn => fn(), sync);
  await restoreLists();
  await sync();
  state.remote = newer("202701010000");
  await update();
  assert.equal(state.writes, 2);
  assert.equal(state.rules.filter(r => r.action.type === "block").length, activeSnapshot().rules.easy.length);
  const first = state.data.cachedLists;
  const firstTime = state.data.cachedAt;
  assert.ok(firstTime > 0);
  await restoreLists();
  assert.equal(activeSnapshot().versions[0],"202701010000");
  await update();
  assert.equal(state.writes,2);
  assert.equal(state.data.cachedAt,firstTime);
  state.offline = true;
  await assert.rejects(update, /offline/);
  state.offline = false;
  state.remote = [files[0], "x".repeat(256001)];
  await assert.rejects(update, /too large/);
  state.remote = [first[0], files[1] + "\n".repeat(12000)];
  await assert.rejects(update, /line limit/);
  state.remote = [files[0] + "x".repeat(16385) + "\n", files[1]];
  await assert.rejects(update, /line limit/);
  assert.equal(state.data.cachedLists,first);
  assert.equal(state.writes,2);
  state.remote = files;
  await assert.rejects(update, /outdated/);
  state.remote = [newer("202701020000")[0],"<html>bad gateway</html>"];
  await assert.rejects(update, /Invalid/);
  state.remote = newer("202701020000");
  state.reject = true;
  await assert.rejects(update, /DNR/);
  assert.equal(state.writes,2);
  state.full = true;
  await assert.rejects(update, /quota/);
  assert.equal(state.writes,4);
  assert.equal(activeSnapshot().versions[0],"202701010000");
  assert.equal(state.data.cachedLists,first);
  state.full = false;
  await update();
  assert.equal(state.data.previousLists,first);
  assert.equal(state.data.previousAt,firstTime);
  state.data.cachedLists = ["corrupt"];
  await restoreLists();
  assert.equal(state.data.cachedLists,first);
  assert.equal(state.data.cachedAt,firstTime);
  assert.equal(activeSnapshot().versions[0],"202701010000");
  state.reject = true;
  await sync();
  assert.equal(activeSnapshot(),undefined);
  assert.equal(state.data.cachedAt,undefined);
  assert.equal(state.data.cachedLists,undefined);
  assert.ok(state.rules.some(rule => rule.action.type === "block"));
});

test("startup and alarm share a daily check, including after browser restart", async t => {
  const state = setup(t);
  let listener, when, checks = 0;
  browser.alarms = {
    create: (name, options) => { when = options.when; },
    onAlarm: {addListener: fn => { listener = fn; }},
  };
  const check = async () => { checks++; };
  const fire = () => listener({name:"update-network-lists"});
  scheduleUpdates(check);
  await fire();
  assert.equal(checks,1);
  assert.equal(when - state.data.lastListCheck,86400000);
  scheduleUpdates(check);
  await fire();
  assert.equal(checks,1);
  state.data.lastListCheck -= 86400000;
  await fire();
  assert.equal(checks,2);
});

