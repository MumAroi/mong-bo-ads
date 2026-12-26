function enableHd(log: (event: string) => void) {
  const hdPlayer = location.pathname === "/play/vid.php";
  // The site's dismiss handler restores pointer events on the player iframe.
  const sideAds = document.createElement("style");
  sideAds.textContent = "#mau-global-ads-wrap .mau-side-slot {display:none!important}";
  let dismissed: string | null = null;
  let closeTimer: number | undefined;
  function dismissPlayerAd() {
    const close = document.querySelector<HTMLButtonElement>(
      '#mau-player-overlay:not([hidden]) button#mau-player-close[data-mau-dismiss="popup"]'
    );
    if (!close || close.closest('[hidden], [aria-hidden="true"]')) {
      clearTimeout(closeTimer);
      dismissed = null;
      return;
    }
    const group = close.getAttribute("aria-controls");
    if (!group || dismissed === group || close.disabled) return;
    dismissed = group;
    clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      if (!close.isConnected || close.getAttribute("aria-controls") !== group ||
          close.disabled || !close.checkVisibility({visibilityProperty:true, opacityProperty:true})) return;
      close.click();
      if (close.closest("[hidden]") || close.getAttribute("aria-controls") !== group) log("popup");
    }, 550);
  }
  let lastAd = "";
  let tried = false;
  function inspectHd() {
    const video = document.querySelector<HTMLVideoElement>("#qinw.jwplayer video.jw-video");
    if (!video || !video.currentSrc || video.ended) return;
    const src = new URL(video.currentSrc);
    if (src.origin !== "https://ads.p2p-cdnmovie.xyz" || !src.pathname.startsWith("/ads/")) return;
    if (lastAd !== video.currentSrc) {
      lastAd = video.currentSrc;
      tried = false;
      log("detected");
    }
    const button = document.querySelector<HTMLElement>("div#skipButton.button");
    if (tried || !button || button.textContent?.trim() !== "กดข้ามโฆษณา" ||
        button.closest("a, [hidden], [inert], [aria-disabled=true]") ||
        !button.offsetWidth || !button.offsetHeight ||
        !button.checkVisibility({opacityProperty:true, visibilityProperty:true}) ||
        getComputedStyle(button).pointerEvents === "none") return;
    tried = true;
    log("attempts");
    button.click();
  }
  function resetHd() {
    lastAd = "";
    tried = false;
  }

  const observer = new MutationObserver(hdPlayer ? inspectHd : dismissPlayerAd);
  observer.observe(document, { childList: true, subtree: true,
    attributeFilter: hdPlayer ? ["style", "src", "class", "hidden"] :
      ["hidden", "disabled", "aria-hidden", "aria-controls"] });
  const events = ["loadedmetadata", "playing", "transitionend"];
  function installStyle() {
    document.documentElement.append(sideAds);
  }
  if (hdPlayer) {
    document.addEventListener("emptied", resetHd, true);
    for (const event of events) document.addEventListener(event, inspectHd, true);
    inspectHd();
  } else {
    if (document.documentElement) installStyle();
    else document.addEventListener("DOMContentLoaded", installStyle, { once: true });
    dismissPlayerAd();
  }
  return () => {
    clearTimeout(closeTimer);
    observer.disconnect();
    document.removeEventListener("DOMContentLoaded", installStyle);
    sideAds.remove();
    document.removeEventListener("emptied", resetHd, true);
    for (const event of events) document.removeEventListener(event, inspectHd, true);
  };
}