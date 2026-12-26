(() => {
  let stop: (() => void) | undefined;
  let generation = 0;
  const style = document.createElement("style");
  const log = (event: string) => { void browser.runtime.sendMessage({ event }).catch(console.error); };
  async function refresh() {
    const current = ++generation;
    const selectors = await browser.runtime.sendMessage({ type: "frameEnabled" }).catch(() => false);
    if (current !== generation) return;
    const enabled = Array.isArray(selectors?.custom) && Array.isArray(selectors?.automatic);
    if (enabled && (selectors.custom.length || selectors.automatic.length)) {
      const custom = selectors.custom.length ? selectors.custom.join(",") + " { display: none !important; }" : "";
      style.textContent = custom + (selectors.automatic.length ? bannerCss(selectors.automatic.join(",")) : "");
      if (!style.isConnected) (document.head ?? document.documentElement)?.append(style);
    } else style.remove();
    if (Boolean(stop) === enabled) return;
    document.dispatchEvent(new Event(enabled ? "mong-bo-enable" : "mong-bo-disable"));
    if (!enabled) {
      stop?.();
      stop = undefined;
      return;
    }
    const generic = enableGeneric(log);
    const hd = location.hostname === "2499hdonline.com" ? enableHd(log) : undefined;
    stop = () => {
      generic();
      hd?.();
    };
  }
  browser.storage.local.onChanged.addListener(changes => {
    if (changes.enabled || changes.sites || changes.frames || changes.custom ||
        changes.easy || changes.thai || changes.cachedLists) void refresh();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) void refresh(); });
  if (!document.documentElement) document.addEventListener("DOMContentLoaded", refresh, { once: true });
  void refresh();
})();
