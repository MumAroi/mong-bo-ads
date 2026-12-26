function mainDuration() {
  // YouTube can retain metadata from the previous watch page after SPA navigation.
  const id = new URL(location.href).searchParams.get("v");
  const watch = document.querySelector("ytd-watch-flexy");
  if (!id || watch?.getAttribute("video-id") !== id) return 0;
  // Firefox isolates page properties. Read only the current video's ID and length.
  try {
    const details = (watch as Element & {wrappedJSObject?: {playerData?: {videoDetails?: {videoId: unknown; lengthSeconds: unknown}}}}).wrappedJSObject?.playerData?.videoDetails;
    if (details) {
      const seconds = details.lengthSeconds;
      if (details.videoId !== id || typeof seconds !== "string" || !/^[0-9]{1,8}$/.test(seconds)) return 0;
      return Number(seconds);
    }
  } catch {
    return 0;
  }
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const initial = performance.getEntriesByType("navigation")[0]?.name;
  if (!canonical || !initial || new URL(canonical.href).searchParams.get("v") !== id ||
      new URL(initial).searchParams.get("v") !== id) return 0;
  const value = document.querySelector<HTMLMetaElement>('meta[itemprop="duration"]')?.content;
  const parts = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value ?? "");
  return parts ? Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0) : 0;
}
function mediaGuard(video: HTMLVideoElement) {
  if (!video.currentSrc || !Number.isFinite(video.duration) || video.duration <= 0) return "duration";
  const main = mainDuration();
  if (!Number.isFinite(main) || !main) return "metadata";
  if (main <= video.duration + 2) return "overlap";
}

function controlAdMedia(root: Element, video: HTMLVideoElement) {
  const source = video.currentSrc;
  const duration = video.duration;
  const previous = video.playbackRate;
  let boosted = false;
  let mutedByUs = false;
  let sought = false;
  let rateChanged = false;

  function onRateChange() {
    if (!boosted || rateChanged || video.playbackRate === 16 || video.ended) return;
    rateChanged = true;
    // A ratechange event cannot distinguish a player reset from a user adjustment.
    reportAd("guard", "rateChanged");
  }

  function restore() {
    video.removeEventListener("ratechange", onRateChange);
    if (boosted && video.playbackRate === 16) video.playbackRate = previous;
    if (mutedByUs && video.muted) video.muted = false;
  }

  function trySeek() {
    if (sought || video.seeking || video.paused || video.ended ||
        video.currentSrc !== source || video.duration !== duration) return;
    const ranges = video.seekable;
    if (!ranges.length || ranges.end(ranges.length - 1) < duration - 0.1) return;
    // Require visible ad UI as well as the player flag before touching the timeline.
    const markers = root.querySelectorAll<HTMLElement>(
      ".ytp-ad-preview-container, .ytp-ad-text, .ytp-ad-badge, .ytp-ad-duration-remaining, .ytp-skip-ad, .ytp-skip-ad-button, .ytp-ad-skip-button"
    );
    if (![...markers].some(el => !el.closest('[hidden], [aria-hidden="true"]') &&
        el.offsetWidth && el.offsetHeight &&
        el.checkVisibility({opacityProperty:true, visibilityProperty:true}))) return;
    if (mediaGuard(video)) return;
    sought = true;
    try {
      if (!video.muted) {
        video.muted = true;
        mutedByUs = true;
      }
      video.currentTime = duration;
      reportAd("seek");
    } catch {
      if (mutedByUs) video.muted = false;
      mutedByUs = false;
      reportAd("guard", "seekFailed");
    }
  }

  if (previous < 16) {
    try {
      video.playbackRate = 16;
      boosted = video.playbackRate === 16;
      video.addEventListener("ratechange", onRateChange);
      reportAd(boosted ? "accelerated16" : "guard", boosted ? null : "rate");
    } catch {
      reportAd("guard", "rate");
    }
  }
  return { video, source, duration, restore, trySeek };
}