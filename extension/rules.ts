export const hosts = ["localhost", "ads.localhost", "127.0.0.1"];
export type CustomRules = { domains: string[]; selectors: string[] };
export type Settings = { easy: boolean; thai: boolean; debug: boolean; enabled: boolean; excluded: string[]; sites: string[]; frames: Record<string, string[]>; custom: Record<string, CustomRules> };
export const defaults: Settings = { easy: true, thai: true, debug: false, enabled: true, excluded: [], sites: [], frames: {}, custom: {} };

export function parseCustomRules(text: string, host: string): CustomRules {
  if (typeof text !== "string" || text.length > 8192) throw Error("กฎยาวเกิน 8,192 ตัวอักษร");
  const domains = new Set<string>();
  const selectors = new Set<string>();
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (!line) continue;
    const selector = /^##([.#]-?[a-zA-Z_][a-zA-Z0-9_-]{0,126})$/.exec(line);
    if (selector) {
      selectors.add(selector[1]);
      continue;
    }
    const domain = (/^\|\|([^|]+)\^$/.exec(line)?.[1] ?? line).toLowerCase();
    if (!validHost(domain) || !/\.[a-z][a-z0-9-]+$/.test(domain))
      throw Error(`บรรทัด ${index + 1} รูปแบบไม่ถูกต้อง`);
    if (host === domain || host.endsWith("." + domain))
      throw Error(`บรรทัด ${index + 1} จะบล็อกเว็บไซต์นี้เอง`);
    domains.add(domain);
  }
  return { domains: [...domains], selectors: [...selectors] };
}

export function allowedFrames(settings: Settings, origins: string[]) {
  const map = new Map<string, Set<string>>();
  if (settings.enabled) for (const site of settings.sites) {
    if (origins.includes(site)) {
      map.set(site, new Set([site, ...(settings.frames[site] ?? []).filter(frame => origins.includes(frame))]));
    }
  }
  return map;
}

export function sitePattern(url: URL) {
  if (!["http:", "https:"].includes(url.protocol) || !validHost(url.hostname) ||
      url.hostname === "www.youtube.com") return null;
  return url.protocol + "//" + url.hostname + "/*";
}

export function isAdRequest(url: URL) {
  return /\/(?:vast|vmap)(?:\.xml)?\/?$/i.test(url.pathname) ||
    (url.hostname === "pubads.g.doubleclick.net" && url.pathname === "/gampad/ads" &&
     /^(?:vast\d*|vmap)$/i.test(url.searchParams.get("output") ?? ""));
}

function validHost(value: string) {
  return value.length <= 253 && value.split(".").every(label =>
    /^[a-z0-9-]{1,63}$/i.test(label) && !label.startsWith("-") && !label.endsWith("-"));
}

export function matchesDomain(host: string, rule: string) {
  const wildcard = rule.startsWith("*.");
  const domain = wildcard ? rule.slice(2) : rule;
  if (!validHost(host) || !validHost(domain)) return false;
  const name = host.toLowerCase();
  const suffix = domain.toLowerCase();
  return name === suffix || (wildcard && name.endsWith("." + suffix));
}

export function rulesFor({ enabled, excluded }: Settings): browser.declarativeNetRequest.Rule[] {
  if (!enabled) return [];
  return hosts.flatMap((host, index) => {
    if (excluded.some(rule => matchesDomain(host, rule))) return [];
    return ["banner.gif", "vast.xml"].map((file, i): browser.declarativeNetRequest.Rule => ({
      id: 2 * index + i + 1,
      priority: 3,
      action: { type: "block" },
      condition: {
        urlFilter: `|http://${host}:43871/mong-bo-test/${file}|`,
        resourceTypes: ["xmlhttprequest", "image"],
      },
    }));
  });
}
