function reportAd(event: string, detail?: string | null) {
  browser.runtime.sendMessage({ event, detail }).catch(console.error);
}

function watchPlayer(root: Element) {
  let clicked = new WeakMap<HTMLButtonElement, boolean>();
  let active = false;
  let attempted = false;
  let retryTimer: number | undefined;
  let media: ReturnType<typeof controlAdMedia> | undefined;
  let guard: string | undefined;

  function reset() {
    clearTimeout(retryTimer);
    media?.restore();
    media = undefined;
    guard = undefined;
    clicked = new WeakMap();
    active = attempted = false;
  }

  function check(retryButton?: Event | HTMLButtonElement) {
    if (!root.isConnected || (youtube && location.pathname !== "/watch")) return reset();
    if (!root.matches("#movie_player.ad-showing")) {
      if (attempted) reportAd("ended");
      if (active) reset();
      return;
    }
    const playing = [...root.querySelectorAll("video")].filter(video =>
      !video.paused && !video.ended && video.readyState >= 2);
    if (media && (!root.contains(media.video) || media.source !== media.video.currentSrc ||
        media.duration !== media.video.duration || playing.length > 1 ||
        (playing.length === 1 && media.video !== playing[0]))) reset();
    if (!playing.length) return;
    if (!active) {
      active = true;
      reportAd("detected");
    }
    if (playing.length === 1) {
      if (!media) {
        const reason = mediaGuard(playing[0]);
        if (reason && reason !== guard) reportAd("guard", reason);
        guard = reason;
        if (!reason) media = controlAdMedia(root, playing[0]);
      }
      media?.trySeek();
    }
    const candidates = root.querySelectorAll<HTMLButtonElement>(
      "button.ytp-ad-skip-button, button.ytp-ad-skip-button-modern, button.ytp-skip-ad-button, .ytp-skip-ad-button button"
    );
    const button = [...candidates].find(el =>
      !el.matches(":disabled") &&
      !el.closest("[hidden], [inert], [aria-hidden=true], [aria-disabled=true]") &&
      el.checkVisibility({opacityProperty: true, visibilityProperty: true}) &&
      el.offsetWidth > 0 && el.offsetHeight > 0 &&
      getComputedStyle(el).pointerEvents !== "none");
    if (!button) return;
    const retry = retryButton instanceof HTMLButtonElement;
    if (retry && button !== retryButton) return;
    const dimmed = Number(getComputedStyle(button).opacity) < 1;
    if (!retry && clicked.has(button) && (!clicked.get(button) || dimmed)) return;
    clearTimeout(retryTimer);
    clicked.set(button, dimmed);
    attempted = true;
    if (retry) {
      const rect = button.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height / 2;
      const target = document.elementFromPoint(clientX, clientY);
      if (!target || !button.contains(target)) return;
      reportAd("attempts", "pointer");
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
        if (!button.isConnected || !root.classList.contains("ad-showing") || button.disabled) break;
        const EventType = type.startsWith("mouse") ? MouseEvent : PointerEvent;
        target.dispatchEvent(new EventType(type, {
          bubbles: true, cancelable: true, composed: true, view: window,
          clientX, clientY, button: 0, buttons: type.endsWith("down") ? 1 : 0,
          pointerType: "mouse", pointerId: 1, isPrimary: true, detail: 1,
        }));
      }
    } else {
      reportAd("attempts", dimmed ? "dimmed" : "click");
      button.click();
      retryTimer = setTimeout(() => check(button), 1000);
    }
    // Only credit a skip if the click handler itself clears the ad state.
    if (root.isConnected && root.id === "movie_player" && !root.classList.contains("ad-showing")) {
      reset();
      reportAd("skipped");

    }
  }

  function onMediaBoundary(event: Event) {
    if (!(event.target instanceof HTMLVideoElement)) return;
    if (media && media.video !== event.target) return;
    if (event.type === "durationchange" && (!media || media.duration === event.target.duration)) return;
    reset();
  }
  const boundaries = ["loadstart", "emptied", "ended", "durationchange"];
  const observer = new MutationObserver(records => {
    if (records.some(record => record.target === root && record.attributeName === "class") ||
        root.classList.contains("ad-showing")) check();
  });
  observer.observe(root, {
    subtree: true, childList: true,
    attributeFilter: ["id", "class", "disabled", "aria-disabled", "hidden", "aria-hidden", "inert", "style"],
  });
  root.addEventListener("playing", check, true);
  for (const event of boundaries) root.addEventListener(event, onMediaBoundary, true);
  root.addEventListener("canplay", check, true);
  window.addEventListener("pagehide", reset);
  document.addEventListener("yt-navigate-start", reset);
  root.addEventListener("loadedmetadata", check, true);
  function onTransition() {
    if (root.classList.contains("ad-showing")) check();
  }
  root.addEventListener("transitionend", onTransition);
  root.addEventListener("animationend", onTransition);
  check();
  return () => {
    reset();
    observer.disconnect();
    root.removeEventListener("playing", check, true);
    for (const event of boundaries) root.removeEventListener(event, onMediaBoundary, true);
    root.removeEventListener("canplay", check, true);
    window.removeEventListener("pagehide", reset);
    document.removeEventListener("yt-navigate-start", reset);
    root.removeEventListener("loadedmetadata", check, true);
    root.removeEventListener("transitionend", onTransition);
    root.removeEventListener("animationend", onTransition);
  };
}

