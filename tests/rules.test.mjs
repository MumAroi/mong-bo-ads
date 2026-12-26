import test from "node:test";
import assert from "node:assert/strict";
import { matchesDomain, rulesFor, sitePattern, isAdRequest, allowedFrames, defaults, parseCustomRules } from "../dist/rules.js";

test("custom rules normalize domains, preserve CSS names and allow clearing", () => {
  assert.deepEqual(parseCustomRules("Ads.example.com\n||ads.example.com^\n##.Sponsor\n###promo", "site.example"),
    {domains: ["ads.example.com"], selectors: [".Sponsor", "#promo"]});
  assert.deepEqual(parseCustomRules("", "site.example"), {domains: [], selectors: []});
});

test("custom rules reject self-blocking, malformed and executable input", () => {
  for (const invalid of ["site.example", "www.site.example", "##body", "##.ad,body", "###x{}", "https://ads.example/", "*.com", "com", "x".repeat(8193)]) {
    assert.throws(() => parseCustomRules(invalid, "www.site.example"));
  }
});

test("embedded hosts require a grant and a per-site opt-in", () => {
  const first = "https://first.example/*", other = "https://other.example/*";
  const player = "https://player.example/*";
  const settings = { ...defaults, sites: [first, other], frames: { [first]: [player] } };
  const grants = [first, other, player];
  const active = allowedFrames(settings, grants);
  assert.ok(active.get(first).has(player));
  assert.ok(active.get(first).has(first));
  assert.ok(!active.get(other).has(player));
  assert.ok(!active.has(player));
  assert.ok(!allowedFrames(settings, [first]).get(first).has(player));
  assert.equal(allowedFrames({ ...settings, enabled: false }, grants).size, 0);
});

test("exact and wildcard host boundaries", () => {
  assert.ok(matchesDomain("EXAMPLE.com", "example.com"));
  assert.ok(matchesDomain("example.com", "*.example.com"));
  assert.ok(matchesDomain("a.b.example.com", "*.Example.com"));
  assert.ok(!matchesDomain("a.example.com", "example.com"));
  for (const host of ["badexample.com", "example.com.net", ".example.com", "a..example.com", "", "-a.example.com", "a".repeat(64) + ".example.com"]) {
    assert.ok(!matchesDomain(host, "*.example.com"));
  }
  assert.ok(!matchesDomain("example.com", "*."));
});

test("network rules respect switches and exceptions", () => {
  const ids = (...excluded) => rulesFor({ enabled: true, excluded }).map(rule => rule.id);
  assert.deepEqual(ids(), [1,2,3,4,5,6]);
  assert.deepEqual(ids("localhost"), [3,4,5,6]);
  assert.deepEqual(ids("*.localhost"), [5,6]);
  assert.deepEqual(rulesFor({ enabled: false, excluded: [] }), []);
});

test("site permissions use an exact HTTP(S) hostname", () => {
  assert.equal(sitePattern(new URL("https://video.example.com:8443/watch")), "https://video.example.com/*");
  assert.equal(sitePattern(new URL("about:config")), null);
  assert.equal(sitePattern(new URL("https://www.youtube.com/watch")), null);
});

test("VAST and VMAP require an explicit ad endpoint", () => {
  for (const path of ["/vast.xml?ad=1", "/ads/vmap", "/player/VAST"]) {
    assert.ok(isAdRequest(new URL(path, "https://example.com")));
  }
  for (const path of ["/vast.mp4", "/video.xml", "/news?next=vast.xml", "/vast/article"]) {
    assert.ok(!isAdRequest(new URL(path, "https://example.com")));
  }
});
