(() => {
  // Idempotency guard — never initialize twice (script double-include,
  // bfcache restore, etc.). Re-running the loader is a common source of
  // duplicate ad requests and runaway memory growth.
  if (window.__gwhAdsInit) return;
  window.__gwhAdsInit = true;

  const productionHosts = new Set(["gamewikihub.com", "www.gamewikihub.com"]);
  const adsAllowedPath =
    location.pathname === "/" || location.pathname === "/index.html";
  const adsDisabled =
    !productionHosts.has(location.hostname) ||
    !adsAllowedPath ||
    new URLSearchParams(location.search).get("noads") === "1";

  if (adsDisabled) {
    document.documentElement.classList.add("ads-disabled");
    return;
  }

  const ADSENSE_SRC =
    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1319817671788428";

  // Load the AdSense library exactly once. The promise is memoized so
  // concurrent callers share a single <script> insertion.
  let scriptPromise = null;
  const loadAdsense = () => {
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise((resolve, reject) => {
      if (document.querySelector("script[data-adsense-loader]")) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.dataset.adsenseLoader = "true";
      script.src = ADSENSE_SRC;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("adsbygoogle.js failed to load"));
      document.head.appendChild(script);
    });
    return scriptPromise;
  };

  // A slot is only safe to fill once it is actually laid out with a
  // non-zero width. Pushing a hidden or zero-width <ins> makes AdSense
  // retry indefinitely ("availableWidth=0"), which is a known cause of
  // Chrome tabs growing until they run out of memory.
  const slotIsRenderable = (slot) => {
    if (slot.dataset.adsRequested || slot.hasAttribute("data-adsbygoogle-status")) return false;
    if (slot.offsetParent === null) return false; // display:none ancestor
    return slot.getBoundingClientRect().width > 0 && getComputedStyle(slot).visibility === "visible";
  };

  const requestAd = (slot) => {
    if (!slotIsRenderable(slot)) return false;
    slot.dataset.adsRequested = "true";
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      return true;
    } catch {
      slot.dataset.adsRequested = "failed";
      return false;
    }
  };

  // The hub has one placement below the directory. Request it only after
  // the loader is ready and the browser can measure a visible container.
  const init = async () => {
    const slot = document.querySelector("main .promo-banner ins.adsbygoogle");
    if (!slot) return;
    try {
      await loadAdsense();
    } catch {
      slot.closest(".promo-frame").hidden = true;
      return;
    }

    let near = !("IntersectionObserver" in window);
    let visibility, size;
    const check = () => {
      if (!near || !slotIsRenderable(slot)) return;
      visibility?.disconnect();
      size?.disconnect();
      requestAd(slot);
    };
    if (!near) {
      visibility = new IntersectionObserver(([entry]) => {
        near = entry.isIntersecting;
        check();
      }, { rootMargin: "200px 0px" });
      visibility.observe(slot.parentElement);
    }
    if ("ResizeObserver" in window) {
      size = new ResizeObserver(check);
      size.observe(slot);
    }
    check();
  };
  if (document.readyState === "complete") init();
  else window.addEventListener("load", init, { once: true });
})();
