import { showCustomRules } from "./editor.js";
document.querySelector("#settings")!.addEventListener("click", () => browser.runtime.openOptionsPage());
import { defaults, hosts, sitePattern, type Settings } from "./rules.js";
const global = document.querySelector<HTMLInputElement>("#global")!;
const site = document.querySelector<HTMLInputElement>("#site")!;
const status = document.querySelector("output")!;

async function showStats(tabId: number, host: string, fixture: boolean, generic: boolean) {
  const key = `stats:${tabId}`;
  const labels = {
    blocked: "ยกเลิกคำขอโฆษณา", popup: "ซ่อนป๊อปอัปโฆษณา",
    detected: "พบช่วงโฆษณา", attempts: "กดปุ่มข้าม",
    seek: "สั่งเลื่อนไปท้ายโฆษณา", accelerated16: "เร่งโฆษณา 16×",
    skipped: "สถานะโฆษณาหายทันที", ended: "โฆษณาจบภายหลัง",
  };
  const note = document.querySelector("#note")!;
  const details: Record<string, string> = {
    pointer: "ลองซ้ำด้วย Pointer Events", dimmed: "กดขณะปุ่มจาง",
    duration: "อ่านความยาวสื่อไม่ได้", changed: "สถานะสื่อหรือปุ่มเปลี่ยน",
    metadata: "ยืนยันข้อมูลคลิปหลักไม่ได้", overlap: "ความยาวอาจตรงกับคลิปหลัก",
    rateChanged: "ความเร็วเปลี่ยนจาก 16×", seekFailed: "ตัวเล่นปฏิเสธการเลื่อน",
    rate: "ตัวเล่นไม่รับความเร็ว 16×", multiple: "มีวิดีโอเล่นพร้อมกันหลายตัว",
  };
  document.querySelector("section")!.hidden = false;

  type Counter = keyof typeof labels;
  type Entry = { time: number; event: Counter | "guard"; detail: string | null };
  let stats: (Partial<Record<Counter, number>> & { log: Entry[] }) | undefined;
  function render() {
    for (const name of Object.keys(labels) as Counter[]) {
      if (name === "blocked" && !generic) continue;
      document.getElementById(name)!.textContent = String(stats?.[name] ?? 0);
    }
    const rows = (stats?.log ?? [])
      .map(({time,event,detail}) => {
        const row = document.createElement("li");
        row.textContent = new Date(time).toLocaleTimeString("th-TH") + " · " +
          (details[detail ?? ""] ?? (event === "guard" ? "—" : labels[event]));
        return row;
      });
    document.querySelector("ol")!.replaceChildren(...(rows.length ? rows : ["ยังไม่มีเหตุการณ์"]));
  }
  browser.storage.session.onChanged.addListener(changes => {
    if (!changes[key]) return;
    stats = changes[key].newValue?.[host];
    render();
  });
  stats = (await browser.storage.session.get(key))[key]?.[host];
  render();
  note.textContent = generic ? "ตัวนับรวมเฉพาะ VAST/VMAP ที่สั่งยกเลิกโดยตรง ไม่รวม EasyList" :
    fixture ? "Firefox ไม่ให้ข้อมูลการบล็อกคำขอ" :
    "YouTube ใช้การกดข้าม ไม่มีการบล็อกคำขอ";
}

async function showFrames(tabId: number, pattern: string, settings: Settings) {
  const panel = document.querySelector<HTMLDetailsElement>("#frames")!;
  const list = panel.querySelector("div")!;
  const saved = settings.frames[pattern] ?? [];
  const frames = new Set(saved);
  const [page] = await browser.scripting.executeScript({
    target: { tabId },
    func: () => [...document.querySelectorAll("iframe[src]")].map(frame =>
      URL.parse(frame.getAttribute("src")!, document.baseURI)?.origin ?? ""),
  });
  for (const origin of page?.result ?? []) {
    const url = URL.parse(origin);
    const frame = url && sitePattern(url);
    if (frame && frame !== pattern) frames.add(frame);
  }
  list.replaceChildren();
  for (const frame of frames) {
    const label = document.createElement("label");
    label.textContent = new URL(frame).origin;
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = saved.includes(frame);
    toggle.onchange = async () => {
      toggle.disabled = true;
      try {
        if (toggle.checked && !await browser.permissions.request({ origins: [frame] })) {
          toggle.checked = false;
          status.value = "ไม่ได้รับสิทธิ์เข้าถึง iframe";
          return;
        }
        const ok = await browser.runtime.sendMessage({
          pattern, frame, host: new URL(pattern).hostname, enabled: toggle.checked,
        });
        if (!ok) throw Error("Frame update failed");
        await browser.tabs.reload(tabId);
      } catch (error) {
        console.error(error);
        toggle.checked = saved.includes(frame);
        status.value = "บันทึกโดเมน iframe ไม่สำเร็จ";
      } finally {
        toggle.disabled = false;
      }
    };
    label.append(toggle);
    list.append(label);
  }
  panel.hidden = frames.size === 0;
}

async function start() {
  const [tab] = await browser.tabs.query({active: true, currentWindow: true});
  if (tab?.id == null) throw new Error("No active tab");
  const tabId = tab.id;
  const url = tab.url ? new URL(tab.url) : undefined;
  const youtube = url?.origin === "https://www.youtube.com";
  const fixture = url?.protocol === "http:" && url.port === "43871" &&
    url.pathname.startsWith("/mong-bo-test/") &&
    hosts.includes(url.hostname);
  const pattern = url && !fixture ? sitePattern(url) : null;
  const host = url && (youtube || fixture || pattern) ? url.hostname : null;
  if (host) document.querySelector("#host")!.textContent = host;
  if (host) showStats(tab.id, host, fixture, !!pattern).catch(error => {
    console.error(error);
    document.querySelector("#note")!.textContent = "อ่านสถิติไม่ได้";
  });

  async function refresh() {
    const settings = await browser.storage.local.get(defaults) as Settings;
    global.checked = settings.enabled;
    document.querySelector("#state")!.textContent = settings.enabled ? "เปิดการป้องกัน" : "ปิดการป้องกัน";
    document.querySelector<HTMLDetailsElement>("#debug")!.hidden = !settings.debug;
    document.querySelector<HTMLDetailsElement>("#frames")!.hidden = true;
    site.checked = pattern ? settings.sites.includes(pattern) &&
      await browser.permissions.contains({ origins: [pattern] }) :
      !!host && !settings.excluded.includes(host);
    global.disabled = false;
    site.disabled = !host || !settings.enabled;
    if (pattern) {
      document.querySelector<HTMLDetailsElement>("#custom")!.hidden = !global.checked || !site.checked;
      if (global.checked && site.checked) {
        showCustomRules(pattern, tabId, settings);
        void showFrames(tabId, pattern, settings).catch(error => {
          console.error(error);
          status.value = "อ่านรายการ iframe ไม่ได้ กรุณารีเฟรช";
        });
      }
      status.value = !global.checked ? "ปิดการบล็อกทั้งหมดอยู่" : site.checked ?
        "เปิดการป้องกันบนเว็บนี้" :
        "เปิดสวิตช์เว็บไซต์นี้เพื่ออนุญาตการเข้าถึง";
      return;
    }
    if (!youtube) {
      status.value = fixture ? "โหมดทดสอบในเครื่อง" : "ไม่รองรับหน้านี้";
      return;
    }
    if (!global.checked || !site.checked) {
      status.value = "ปิดการข้ามโฆษณาอยู่";
      return;
    }
    if (url?.pathname !== "/watch") {
      status.value = "รองรับเฉพาะหน้าวิดีโอ /watch";
      return;
    }
    try {
      const info = await browser.tabs.sendMessage(tabId, { type: "playerStatus" }, { frameId: 0 });
      status.value = !info.enabled ? "สคริปต์ยังไม่เปิดทำงาน" :
        !info.player ? "ยังไม่พบตัวเล่น" :
        info.ad ? "พบโฆษณา กำลังตรวจปุ่มข้าม" : "พบตัวเล่น ยังไม่พบสถานะโฆษณา";
    } catch {
      status.value = "สคริปต์ไม่ตอบสนอง โปรดตรวจสิทธิ์ของ YouTube แล้วรีเฟรชหน้า";
    }
  }
  await refresh();

  for (const control of [global, site]) {
    control.onchange = async () => {
      global.disabled = site.disabled = true;
      try {
        if (control === site && pattern && site.checked &&
            !await browser.permissions.request({ origins: [pattern] })) {
          await refresh();
          status.value = "ไม่ได้รับสิทธิ์เข้าถึงเว็บไซต์";
          return;
        }
        const saved = await browser.runtime.sendMessage({
          pattern: control === site ? pattern : null,
          host: control === site ? host : null, enabled: control.checked,
        });
        if (!saved) throw new Error("No response");
      } catch (error) {
        console.error(error);
        await refresh();
        status.value = "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง";
        return;
      }
      await refresh();
      if (host) await browser.tabs.reload(tabId);
    };
  }
}
start().catch(error => {
  console.error(error);
  status.value = "โหลดการตั้งค่าไม่สำเร็จ";
});

const listTime = new Intl.DateTimeFormat("th-TH", {
  day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit",
});

async function showLists() {
  const state = document.getElementById("filter-state")!;
  try {
    const [settings, info] = await Promise.all([
      browser.storage.local.get({ enabled: defaults.enabled, easy: defaults.easy, thai: defaults.thai }),
      browser.runtime.sendMessage({ type: "listStatus" }),
    ]);
    for (const key of ["easy", "thai"] as const) {
      const badge = document.getElementById(key)!;
      const name = key === "easy" ? "EasyList" : "EasyList Thailand";
      badge.textContent = name + (settings[key] ? " · เปิด" : " · ปิด");
      badge.classList.toggle("on", settings.enabled && settings[key]);
    }
    const paused = !settings.enabled || !(settings.easy || settings.thai);
    const failed = info.listCheck?.ok === false;
    state.classList.toggle("failed", !paused && failed);
    state.textContent = paused ? "พักการอัปเดต" : failed ? "ตรวจไม่สำเร็จ · ใช้กฎเดิม" : "ตรวจทุก 24 ชม.";
    document.getElementById("checked-at")!.textContent = info.listCheck ?
      listTime.format(info.listCheck.at) + (failed ? " · ล้มเหลว" : "") : "ยังไม่มีข้อมูล";
    document.getElementById("installed-at")!.textContent = !info.cached ? "ใช้กฎที่ติดมากับส่วนขยาย" :
      info.cachedAt ? listTime.format(info.cachedAt) : "ใช้แคชเดิม · ไม่ทราบเวลา";
  } catch (error) {
    state.textContent = "อ่านสถานะไม่ได้";
    console.error(error);
  }
}

browser.storage.local.onChanged.addListener(changes => {
  if (changes.listCheck || changes.cachedAt || changes.easy || changes.thai || changes.enabled) void showLists();
});
void showLists();
