// Page world only. Keep explicit link clicks and non-ad destinations intact.
(() => {
  const original = window.open;
  let enabled = true;
  document.addEventListener("mong-bo-disable", () => { enabled = false; });
  document.addEventListener("mong-bo-enable", () => { enabled = true; });

  function adDestination(value: string) {
    const url = URL.parse(value, document.baseURI);
    return url && /^https?:$/.test(url.protocol) &&
      (/^\/(?:popunder|ad-popup|popup-ad|ad-redirect|redirect-ad)(?:\/|$)/i.test(url.pathname) ||
       /(^|\.)(?:popads\.net|popcash\.net)$/i.test(url.hostname)) ? url.href : null;
  }

  let link: string | undefined;
  window.addEventListener("click", event => {
    if (!event.isTrusted) return;
    const anchor = event.composedPath().find(item => item instanceof HTMLAnchorElement);
    link = anchor?.href;
    setTimeout(() => { link = undefined; }, 0);
  }, true);

  window.open = function (...args: Parameters<typeof window.open>) {
    const [value] = args;
    if (enabled && value) {
      const destination = adDestination(String(value));
      if (destination && destination !== link) return null;
    }
    return original.apply(window, args);
  };

  // Cancel scripted navigations before Firefox leaves the current document.
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  navigation?.addEventListener("navigate", event => {
    const nav = event as Event & {
      userInitiated: boolean;
      navigationType: string;
      destination: { url: string; sameDocument: boolean };
    };
    if (!enabled || !event.cancelable || nav.userInitiated || nav.destination.sameDocument ||
        nav.navigationType === "reload" || nav.navigationType === "traverse") return;
    const destination = adDestination(nav.destination.url);
    if (destination && destination !== link) event.preventDefault();
  });
})();
