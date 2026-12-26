import test from "node:test";
import assert from "node:assert/strict";
import { compileLists } from "../scripts/filters.mjs";

test("unsupported syntax never turns into a broader block", () => {
  const { conditions } = compileLists([
    "||ads.example^", "||ads.example^", "||cdn.example^$third-party",
    "||example.org^$domain=site.example", "##.box", "! comment",
  ], ["||thai.example", "||video.example/ad/*.xml$xmlhttprequest", "||example.org/foo$redirect=noopjs"]);
  assert.deepEqual(conditions[0].requestDomains, ["ads.example"]);
  assert.deepEqual(conditions[1].requestDomains, ["thai.example"]);
  assert.deepEqual(conditions[2], {urlFilter: "||video.example/ad/*.xml", resourceTypes:["xmlhttprequest"]});
  assert.equal(conditions.length, 3);
  assert.ok(conditions.every(rule => !rule.resourceTypes.includes("main_frame")));
});

test("host exceptions take precedence across lists and subdomains", () => {
  const easy = ["||ads.example^", "||child.safe.example^", "@@||media.example/player.js"];
  const thai = ["@@||allow.ads.example^", "@@||safe.example^", "||media.example/ad/"];
  assert.deepEqual(compileLists(easy, thai).conditions, []);
});

import { compileCosmetic, cosmeticSelectors } from "../dist/compiler.js";

test("bound cosmetic expansion and ignore invalid host lengths", () => {
  const domains = Array(250).fill("ads.example").join(",");
  assert.throws(() => compileCosmetic(Array(201).fill(domains + "##.ad"), []), /Too many/);
  const invalid = "a.".repeat(125) + "example";
  assert.deepEqual(compileLists(["||" + invalid + "^"], ["||" + invalid + "/ad/"]).conditions, []);
  assert.deepEqual(compileCosmetic([invalid + "##.ad"], []).easy, {});
});

test("cosmetic rules respect frame host, list switches and exceptions", () => {
  const index = compileCosmetic([
    "example.org,news.example##.sidebar-ad",
    "example.org###adslot1", "##.global-ad", "example.org##.player",
    "example.org##.ad:has(video)", "example.org##.ad,body",
    "example.org,~safe.example.org##.top-ad",
  ], ["safe.example.org#@#.sidebar-ad", "example.org##.thai-ads", "#@##adslot1"]);
  const get = (host, lists = "easy,thai") => cosmeticSelectors(index, host, lists);
  assert.deepEqual(get("www.example.org"), [".sidebar-ad", ".thai-ads"]);
  assert.deepEqual(get("safe.example.org"), [".thai-ads"]);
  assert.deepEqual(get("news.example"), [".sidebar-ad"]);
  assert.deepEqual(get("notexample.org"), []);
  assert.deepEqual(get("example.org","thai"), [".thai-ads"]);
  assert.deepEqual(get("example.org","easy"), [".sidebar-ad"]);
  assert.deepEqual(get("example.org",""), []);
});
