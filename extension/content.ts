const youtube = location.origin === "https://www.youtube.com";
function enable() {
  if (youtube) return enableYouTube();
  const style = document.createElement("style");
  style.textContent = "[data-mong-bo-banner], [data-mong-bo-ad-overlay], [data-mong-bo-ad-popup] { display: none !important; }";
  document.head.append(style);

  let player: Element | null = null, detach: (() => void) | null = null;
  function attach() {
    const next = document.querySelector("body > main");
    if (player === next) return;
    detach?.();
    player = next;
    detach = player && watchPlayer(player);
  }
  const observer = new MutationObserver(attach);
  observer.observe(document.body, {childList: true});
  attach();
  return () => {
    observer.disconnect();
    detach?.();
    style.remove();
  };
}

async function start() {
  if (!youtube && location.port !== "43871") return;
  if (window !== top) {
    try {
      if (!top || top.location.origin !== location.origin ||
          !top.location.pathname.startsWith("/mong-bo-test/")) return;
    } catch {
      return;
    }
  }
  let stop: (() => void) | undefined;
  const state = { enabled: true, excluded: [] as string[] };
  function sync() {
    if (state.enabled && !state.excluded.includes(location.hostname)) {
      stop ??= enable();
    } else {
      stop?.();
      stop = undefined;
    }
  }
  Object.assign(state, await browser.storage.local.get(state));
  if (youtube) browser.runtime.onMessage.addListener(message => {
    if (message?.type !== "playerStatus") return;
    const player = document.getElementById("movie_player");
    return Promise.resolve({
      enabled: Boolean(stop),
      player: Boolean(player),
      ad: Boolean(player?.classList.contains("ad-showing")),
    });
  });
  browser.storage.local.onChanged.addListener(changes => {
    if (changes.enabled) state.enabled = changes.enabled.newValue ?? true;
    if (changes.excluded) state.excluded = changes.excluded.newValue ?? [];
    sync();
  });
  sync();
}
start().catch(console.error);
