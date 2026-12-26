import { sitePattern, parseCustomRules, type Settings } from "./rules.js";
export function showCustomRules(pattern: string, tabId: number | null, settings: Settings) {
  const panel = document.querySelector<HTMLDetailsElement>("#custom")!;
  const form = panel.querySelector("form")!;
  const input = form.querySelector("textarea")!;
  const save = form.querySelector("button")!;
  const feedback = form.querySelector("output")!;
  const rules = settings.custom[pattern];
  panel.hidden = false;
  input.value = ""; feedback.value = "";
  if (rules) input.value = [...rules.domains, ...rules.selectors.map(s => "##" + s)].join("\n");
  form.onsubmit = async event => {
    event.preventDefault();
    const text = input.value;
    try {
      parseCustomRules(text, new URL(pattern).hostname);
    } catch (error) {
      feedback.value = (error as Error).message;
      return;
    }
    save.disabled = true;
    try {
      const saved = await browser.runtime.sendMessage({ type: "custom", pattern, text });
      if (!saved) throw Error("Rules not saved");
      feedback.value = text.trim() ? "บันทึกกฎแล้ว" : "ลบกฎแล้ว";
      if (tabId === null) return;
      const tab = await browser.tabs.get(tabId);
      if (tab.url && sitePattern(new URL(tab.url)) === pattern) await browser.tabs.reload(tabId);
    } catch (error) {
      console.error(error);
      feedback.value = "บันทึกหรือโหลดหน้าใหม่ไม่สำเร็จ";
    } finally {
      save.disabled = false;
    }
  };
}

