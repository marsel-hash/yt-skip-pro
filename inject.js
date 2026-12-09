(() => {
  "use strict";

  let blockPlayerAds = true;
  let hideBannerAds = true;

  try {
    const cachedPrefs = JSON.parse(localStorage.getItem("ytps_prefs") || "null");
    if (cachedPrefs && typeof cachedPrefs === "object") {
      if (typeof cachedPrefs.blockPlayerAds === "boolean") {
        blockPlayerAds = cachedPrefs.blockPlayerAds;
      }
      if (typeof cachedPrefs.hideBannerAds === "boolean") {
        hideBannerAds = cachedPrefs.hideBannerAds;
      }
    }
  } catch {
    // Ignore storage access errors
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "ytps-config") {
      return;
    }
    if (typeof event.data.blockPlayerAds === "boolean") {
      blockPlayerAds = event.data.blockPlayerAds;
    }
    if (typeof event.data.hideBannerAds === "boolean") {
      hideBannerAds = event.data.hideBannerAds;
    }
  });

  const PLAYER_AD_ARRAY_KEYS = ["adPlacements", "playerAds", "adSlots"];
  const ENFORCEMENT_KEYS = [
    "bkaEnforcementMessageViewModel",
    "enforcementMessageViewModel"
  ];

  const BANNER_AD_RENDERERS = new Set([
    "adSlotRenderer",
    "promotedSparklesWebRenderer",
    "promotedSparklesTextSearchRenderer",
    "bannerPromoRenderer",
    "statementBannerRenderer",
    "inFeedAdLayoutRenderer",
    "displayAdRenderer",
    "companionAdRenderer",
    "actionCompanionAdRenderer",
    "adsEngagementPanelContentRenderer",
    "compactPromotedVideoRenderer",
    "brandVideoSingletonRenderer",
    "brandVideoShelfRenderer",
    "primetimePromoRenderer"
  ]);

  function isAdOnlyItem(item) {
    if (!item || typeof item !== "object") return false;
    for (const key of BANNER_AD_RENDERERS) {
      if (key in item) return true;
    }
    if (item.richItemRenderer && item.richItemRenderer.content) {
      return isAdOnlyItem(item.richItemRenderer.content);
    }
    if (item.engagementPanelSectionListRenderer) {
      const ep = item.engagementPanelSectionListRenderer;
      if (
        ep.panelIdentifier === "engagement-panel-ads" ||
        ep.targetId === "engagement-panel-ads"
      ) {
        return true;
      }
      if (ep.content && isAdOnlyItem(ep.content)) {
        return true;
      }
    }
    return false;
  }

  function pruneAds(root, depth = 0, seen = new WeakSet()) {
    if (!root || typeof root !== "object" || depth > 14) return root;
    if (seen.has(root)) return root;
    seen.add(root);

    if (Array.isArray(root)) {
      for (let i = root.length - 1; i >= 0; i--) {
        const el = root[i];
        if (hideBannerAds && isAdOnlyItem(el)) {
          root.splice(i, 1);
        } else if (el && typeof el === "object") {
          pruneAds(el, depth + 1, seen);
        }
      }
      return root;
    }

    if (blockPlayerAds) {
      for (const k of PLAYER_AD_ARRAY_KEYS) {
        if (k in root && Array.isArray(root[k])) {
          root[k] = [];
        }
      }
      if ("adBreakHeartbeatParams" in root) {
        delete root.adBreakHeartbeatParams;
      }
    }

    for (const ek of ENFORCEMENT_KEYS) {
      if (ek in root) {
        delete root[ek];
      }
    }

    if (hideBannerAds) {
      for (const k of BANNER_AD_RENDERERS) {
        if (k in root) {
          delete root[k];
        }
      }
    }

    const keys = Object.keys(root);
    for (let i = 0; i < keys.length; i++) {
      const val = root[keys[i]];
      if (val && typeof val === "object") {
        pruneAds(val, depth + 1, seen);
      }
    }
    return root;
  }

  function shouldInspectObject(obj) {
    if (!obj || typeof obj !== "object") return false;
    return (
      "adPlacements" in obj ||
      "playerAds" in obj ||
      "adSlots" in obj ||
      "auxiliaryUi" in obj ||
      "engagementPanels" in obj ||
      "contents" in obj ||
      "playerResponse" in obj ||
      "onResponseReceivedEndpoints" in obj ||
      "onResponseReceivedActions" in obj
    );
  }

  function sanitizePayload(data) {
    if (!blockPlayerAds && !hideBannerAds) return data;
    if (shouldInspectObject(data)) {
      pruneAds(data);
    }
    return data;
  }

  function hookGlobalProperty(propName) {
    try {
      let internalValue = window[propName];
      if (internalValue && typeof internalValue === "object") {
        sanitizePayload(internalValue);
      }
      const desc = Object.getOwnPropertyDescriptor(window, propName);
      if (desc && desc.configurable === false) return;

      Object.defineProperty(window, propName, {
        configurable: true,
        enumerable: true,
        get() {
          return internalValue;
        },
        set(nextVal) {
          internalValue = nextVal && typeof nextVal === "object" ? sanitizePayload(nextVal) : nextVal;
        }
      });
    } catch {
      // Ignore non-configurable properties
    }
  }

  hookGlobalProperty("ytInitialPlayerResponse");
  hookGlobalProperty("ytInitialData");

  // Patch JSON.parse so XHR/inline payloads are also sanitized
  const originalJsonParse = JSON.parse;
  JSON.parse = function (...args) {
    const parsed = originalJsonParse.apply(this, args);
    if ((blockPlayerAds || hideBannerAds) && parsed && typeof parsed === "object") {
      if (
        "adPlacements" in parsed ||
        "playerAds" in parsed ||
        "adSlots" in parsed ||
        "auxiliaryUi" in parsed ||
        "engagementPanels" in parsed ||
        "playerResponse" in parsed
      ) {
        pruneAds(parsed);
      }
    }
    return parsed;
  };

  // Patch window.fetch for YouTube API endpoints
  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    const TARGET_ENDPOINTS = [
      "/youtubei/v1/player",
      "/youtubei/v1/next",
      "/youtubei/v1/browse",
      "/youtubei/v1/search",
      "/youtubei/v1/reel/"
    ];

    window.fetch = async function (...args) {
      const response = await originalFetch.apply(this, args);
      if (!blockPlayerAds && !hideBannerAds) return response;

      try {
        const reqUrl = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
        const isTarget = TARGET_ENDPOINTS.some((ep) => reqUrl.includes(ep));
        if (!isTarget || !response.ok) return response;

        const ctype = response.headers.get("content-type") || "";
        if (!ctype.includes("application/json")) return response;

        const cloned = response.clone();
        const json = await cloned.json();
        sanitizePayload(json);

        return new Response(JSON.stringify(json), {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
      } catch {
        return response;
      }
    };
  }
})();
