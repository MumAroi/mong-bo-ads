function bannerCss(selectors: string) {
  const protectedElements = "html, body, video, audio, iframe, form, input, textarea, select, button, [role=button], :fullscreen";
  return ":is(" + selectors + "):not(" + protectedElements + ", :has(" + protectedElements + ")) { display: none !important; }";
}

function enableGeneric(log: (event: string) => void) {
  const banners = document.createElement("style");
  banners.textContent = bannerCss(`.ad-banner, .ads-banner, .floating-ad, .sticky-ad, .side-ad, .ad-rail,
        [data-ad-banner]:not([data-ad-banner="false"]), ins.adsbygoogle`);
  function installBanners() {
    (document.head ?? document.documentElement).append(banners);
  }
  if (document.documentElement) installBanners();
  else document.addEventListener("DOMContentLoaded", installBanners, { once: true });
  const ad = ".video-js.vjs-ad-playing, .jwplayer.jw-flag-ads, .jwplayer.jw-flag-ad, [data-ad-playing=true], .ad-showing, .ad-playing";
  const skip = "button[data-skip-ad], button.skip-ad, button.vjs-ad-skip-button, .jw-skip.jw-skippable, button.videoAdUiSkipButton, button.ytp-ad-skip-button, button.ytp-skip-ad-button, button[aria-label='Skip Ad' i], button[aria-label='Skip Ads' i], button[aria-label='ข้ามโฆษณา']";
  const popup = "[data-ad-popup]:not([data-ad-popup=false]), .ad-popup, .ads-popup, .ad-overlay, .vjs-ad-overlay";
  const clicked = new WeakMap<Element, Element>();
  const detected = new WeakSet<Element>();
  const hidden = new Set<HTMLElement>();
  function inspect(player: Element) {
    const video = player.querySelector("video");
    if (!video || video.paused || video.ended || video.readyState < 2) return;
    if (!detected.has(player)) {
      detected.add(player);
      log("detected");
    }
    for (const button of player.querySelectorAll<HTMLElement>(skip)) {
      if (clicked.get(player) === button || button.closest(ad) !== player ||
          button.closest("[hidden], [inert], [aria-hidden=true], [aria-disabled=true], a[href]") ||
          button.matches(":disabled") || !button.offsetWidth || !button.offsetHeight ||
          !button.checkVisibility({opacityProperty:true, visibilityProperty:true}) ||
          getComputedStyle(button).pointerEvents === "none") continue;
      clicked.set(player, button);
      log("attempts");
      button.click();
      if (player.isConnected && !player.matches(ad)) {
        log("skipped");
        detected.delete(player);
        clicked.delete(player);
      }
      break;
    }
  }

  function updatePopup(el: Element) {
    if (!(el instanceof HTMLElement) || (el.hidden && !hidden.has(el))) return;
    if (!el.isConnected || !el.matches(popup) || el.matches("video, iframe, form, input, button, [role=button]") ||
        el.querySelector("video, iframe, form, input, " + skip)) {
      if (hidden.delete(el)) el.hidden = false;
    } else if (!el.hidden) {
      hidden.add(el);
      el.hidden = true;
      log("popup");
    }
  }

  function playing(event: Event) {
    if (!(event.target instanceof HTMLVideoElement)) return;
    const player = event.target.closest(ad);
    if (player) inspect(player);
  }

  function scan(node: Element, players: Set<Element>) {
    if (!node.isConnected) return;
    if (node.matches(popup)) updatePopup(node);
    for (const el of node.querySelectorAll(popup)) updatePopup(el);
    if (node.matches(ad)) players.add(node);
    for (const child of node.querySelectorAll(ad)) players.add(child);
  }

  const observer = new MutationObserver(records => {
    const players = new Set<Element>();
    const targets = new Set<Element>();
    const boxes = new Set<Element>();
    let removed = false;
    for (const record of records) {
      if (record.target instanceof Element) targets.add(record.target);
      for (const el of record.addedNodes) if (el instanceof Element) scan(el, players);
      removed ||= record.removedNodes.length > 0;
    }
    if (removed) {
      for (const el of hidden) if (!el.isConnected) updatePopup(el);
    }
    for (const el of targets) {
      if (!el.isConnected) continue;
      const player = el.closest(ad);
      if (player !== el) {
        detected.delete(el);
        clicked.delete(el);
      }
      if (player) players.add(player);
      if (el instanceof HTMLElement && hidden.has(el)) boxes.add(el);
      for (let box = el.closest(popup); box; box = box.parentElement?.closest(popup) ?? null) boxes.add(box);
    }
    for (const box of boxes) updatePopup(box);
    for (const player of players) if (player.isConnected && player.matches(ad)) inspect(player);
  });
  document.addEventListener("playing", playing, true);
  observer.observe(document, { childList: true, subtree: true,
    attributeFilter: ["class", "data-ad-playing", "disabled", "aria-disabled", "hidden", "aria-hidden", "data-ad-popup", "aria-label"] });
  if (document.documentElement) {
    const players = new Set<Element>();
    scan(document.documentElement, players);
    for (const player of players) inspect(player);
  }
  return () => {
    document.removeEventListener("DOMContentLoaded", installBanners);
    banners.remove();
    observer.disconnect();
    document.removeEventListener("playing", playing, true);
    for (const el of hidden) el.hidden = false;
    hidden.clear();
  };
}
