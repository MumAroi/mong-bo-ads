type Condition = browser.declarativeNetRequest.Rule['condition'];
const resources: NonNullable<Condition['resourceTypes']> = ["image", "script", "stylesheet", "xmlhttprequest", "media", "sub_frame"];
const host = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
function validDomain(name: string) {
  return name.length <= 253 && host.test(name);
}

export function compileLists(easy: string[], thai: string[]) {
  const exceptions = new Set<string>();
  const parents = new Set<string>();
  for (const line of [...easy, ...thai]) {
    const match = /^@@\|\|([a-z0-9.-]+)/i.exec(line);
    if (!match || match[1].length > 253) continue;
    const name = match[1].toLowerCase();
    if (exceptions.has(name)) continue;
    exceptions.add(name);
    for (let dot = name.indexOf("."); dot >= 0; dot = name.indexOf(".", dot + 1)) {
      parents.add(name.slice(dot + 1));
      if (parents.size > 50000) throw Error("Too many exception domains");
    }
  }
  function excepted(domain: string) {
    if (parents.has(domain) || exceptions.has(domain)) return true;
    for (let dot = domain.indexOf("."); dot >= 0; dot = domain.indexOf(".", dot + 1)) {
      if (exceptions.has(domain.slice(dot + 1))) return true;
    }
    return false;
  }
  const domains = new Set<string>();
  for (const line of easy) {
    const match = /^\|\|([a-z0-9.-]+)\^$/i.exec(line);
    if (!match || !validDomain(match[1])) continue;
    const domain = match[1].toLowerCase();
    if (!excepted(domain)) domains.add(domain);
  }
  const thaiHosts = new Set<string>();
  for (const line of thai) {
    const match = /^\|\|([a-z0-9.-]+)$/i.exec(line);
    if (!match || !validDomain(match[1])) continue;
    const domain = match[1].toLowerCase();
    if (!excepted(domain)) thaiHosts.add(domain);
  }
  const conditions: Condition[] = [];
  const sorted = [...domains].sort();
  for (let i = 0; i < sorted.length; i += 1000) {
    conditions.push({ requestDomains: sorted.slice(i, i + 1000), resourceTypes: resources });
  }
  const easyCount = conditions.length;
  if (thaiHosts.size) conditions.push({ requestDomains: [...thaiHosts].sort(), resourceTypes: resources });
  let paths = 0;
  for (const line of new Set(thai)) {
    const match = /^\|\|([a-z0-9.-]+)(\/[a-z0-9_./*?%=&^+-]+)(?:\$(image|script|stylesheet|xmlhttprequest|media|subdocument))?$/i.exec(line);
    if (!match || !validDomain(match[1]) || line.length > 512) continue;
    const domain = match[1].toLowerCase();
    if (excepted(domain)) continue;
    const type = match[3]?.toLowerCase();
    conditions.push({
      urlFilter: "||" + domain + match[2],
      resourceTypes: type ? [type === "subdocument" ? "sub_frame" : type as typeof resources[number]] : resources,
    });
    paths++;
  }
  return { conditions, easyCount, domains: sorted.length, thaiHosts: thaiHosts.size, paths };
}


type CosmeticIndex = Record<string, string[]>;

export function compileCosmetic(easy: string[], thai: string[]) {
  let entries = 0;
  const index: Record<"easy" | "thai" | "except", CosmeticIndex> = { easy: {}, thai: {}, except: {} };
  for (const source of ["easy", "thai"] as const) {
    for (const line of source === "easy" ? easy : thai) {
      if (line.length > 4096 || !line.includes("#")) continue;
      const match = /^([a-z0-9.,-]*)(##|#@#)([.#][a-z_][a-z0-9_-]{0,126})$/i.exec(line);
      if (!match) continue;
      const [, names, operator, selector] = match;
      const exception = operator === "#@#";
      if (!exception && (!names || !/(?:^|[-_])(?:ads?|adverts?|advertising|advertisement|banner|adsense|adslot|adbox|adunit|adserver|adwrapper|adcontainer|adbanner)(?:[-_0-9]|$)/i.test(selector.slice(1)))) continue;
      const domains = names.split(",");
      if (names && !domains.every(validDomain)) continue;
      entries += domains.length;
      if (entries > 50000) throw Error("Too many cosmetic rules");
      const target = index[exception ? "except" : source];
      for (const domain of domains) (target[domain.toLowerCase()] ??= []).push(selector);
    }
  }
  return index;
}

export function cosmeticSelectors(index: ReturnType<typeof compileCosmetic>, hostname: string, lists: string) {
  const result = new Set<string>();
  const exempt = new Set(index.except[""]);
  const selected = lists.split(",");
  const labels = hostname.toLowerCase().split(".");
  while (labels.length > 1) {
    const domain = labels.join(".");
    for (const selector of index.except[domain] ?? []) exempt.add(selector);
    for (const key of ["easy", "thai"] as const) {
      if (selected.includes(key)) for (const selector of index[key][domain] ?? []) result.add(selector);
    }
    labels.shift();
  }
  return [...result].filter(selector => !exempt.has(selector)).slice(0, 128);
}
