function enableYouTube() {
  let player: Element | null = null, detach: (() => void) | null = null;
  function attach() {
    const next = document.getElementById("movie_player");
    if (player === next) return;
    detach?.();
    player = next;
    detach = player && watchPlayer(player);
  }
  document.addEventListener("playing", attach, true);
  document.addEventListener("yt-navigate-finish", attach);
  attach();
  return () => {
    document.removeEventListener("playing", attach, true);
    document.removeEventListener("yt-navigate-finish", attach);
    detach?.();
  };
}
