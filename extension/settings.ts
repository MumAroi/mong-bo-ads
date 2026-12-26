import { defaults, sitePattern, type Settings } from "./rules.js";
import { showCustomRules } from "./editor.js";

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const message = document.querySelector<HTMLOutputElement>("#message")!;
const sites = document.querySelector<HTMLSelectElement>("#sites")!;
const manage = document.querySelector<HTMLDivElement>("#manage")!;
const embeds = document.querySelector<HTMLDivElement>("#embeds")!;
const knownFrames = new Map<string, Set<string>>();
const read = async () => await browser.storage.local.get(defaults) as Settings;

function bind(toggle: HTMLInputElement, checked: boolean, data: {
  host: string | null; preference?: string; pattern?: string; frame?: string;
}) {
  toggle.checked = checked;
  toggle.disabled = false;
  toggle.onchange = async () => {
    toggle.disabled = true;
    const enabled = toggle.checked;
    try {
      const origin = data.frame ?? data.pattern;
      if (enabled && origin && !await browser.permissions.request({ origins: [origin] })) {
        toggle.checked = false;
        message.value = "ไม่ได้รับสิทธิ์เข้าถึงเว็บไซต์";
        return;
      }
      if (!await browser.runtime.sendMessage({ ...data, enabled })) throw Error("Settings rejected");
      message.value = "บันทึกแล้ว";
      if (data.pattern && !data.frame) await renderSite();
    } catch (error) {
      console.error(error);
      toggle.checked = !enabled;
      message.value = "บันทึกไม่สำเร็จ โปรดลองอีกครั้ง";
    } finally {
      toggle.disabled = false;
    }
  };
}

async function renderSite() {
  const pattern = sites.value;
  manage.hidden = !pattern;
  if (!pattern) return;
  const settings = await read();
  if (pattern !== sites.value) return;
  const host = new URL(pattern).hostname;
  const enabled = settings.sites.includes(pattern);
  bind(input("enabled"), enabled, { host, pattern });
  embeds.replaceChildren();
  const saved = settings.frames[pattern] ?? [];
  const known = new Set([...saved, ...(knownFrames.get(pattern) ?? [])]);
  knownFrames.set(pattern, known);
  for (const frame of known) {
    const label = document.createElement("label");
    label.textContent = "iframe · " + new URL(frame).origin;
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.role = "switch";
    bind(toggle, saved.includes(frame), { host, pattern, frame });
    toggle.disabled = !enabled;
    label.append(toggle);
    embeds.append(label);
  }
  const custom = document.querySelector<HTMLDetailsElement>("#custom")!;
  custom.hidden = !enabled && !settings.custom[pattern];
  if (!custom.hidden) showCustomRules(pattern, null, settings);
}

async function start() {
  const settings = await read();
  for (const preference of ["easy","thai","debug"] as const) {
    bind(input(preference), settings[preference], { preference, host: null });
  }
  bind(input("youtube"), !settings.excluded.includes("www.youtube.com"), { host: "www.youtube.com" });
  const patterns = new Set([...settings.sites, ...Object.keys(settings.custom), ...Object.keys(settings.frames)]);
  for (const origin of (await browser.permissions.getAll()).origins ?? []) {
    const url = URL.parse(origin);
    if (url && sitePattern(url) === origin) patterns.add(origin);
  }
  for (const pattern of [...patterns].sort()) sites.add(new Option(new URL(pattern).origin, pattern));
  if (!patterns.size) {
    sites.add(new Option("เปิดเว็บไซต์จากเมนูส่วนขยายก่อน", ""));
    sites.disabled = true;
  }
  sites.onchange = () => { message.value = ""; void renderSite(); };
  await renderSite();
}
start().catch(error => { console.error(error); message.value = "โหลดการตั้งค่าไม่สำเร็จ"; });
