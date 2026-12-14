(() => {
  "use strict";

  let blockPlayerAds = true;
  let hideBannerAds = true;

  try {
    const cached = JSON.parse(localStorage.getItem("ytps_prefs") || "null");
    if (cached && typeof cached === "object") {
      if (typeof cached.blockPlayerAds === "boolean") {
        blockPlayerAds = cached.blockPlayerAds;
      }
      if (typeof cached.hideBannerAds === "boolean") {
        hideBannerAds = cached.hideBannerAds;
      }
    }
  } catch {
    // Ignore storage errors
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

  // Mask patched native functions so Function.prototype.toString looks authentic
  const nativeToStringMap = new WeakMap();
  const origFnToString = Function.prototype.toString;
  const patchedFnToString = function toString() {
    if (nativeToStringMap.has(this)) {
      return nativeToStringMap.get(this);
    }
    return origFnToString.call(this);
  };
  nativeToStringMap.set(patchedFnToString, "function toString() { [native code] }");
  try {
    Object.defineProperty(Function.prototype, "toString", {
      configurable: true,
      writable: true,
      value: patchedFnToString
    });
  } catch {
    // Ignore if non-configurable
  }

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

  function isAdItem(item) {
    if (!item || typeof item !== "object") return false;
    for (const key of BANNER_AD_RENDERERS) {
      if (key in item) return true;
    }
    if (item.richItemRenderer && item.richItemRenderer.content) {
      return isAdItem(item.richItemRenderer.content);
    }
    if (item.engagementPanelSectionListRenderer) {
      const ep = item.engagementPanelSectionListRenderer;
      if (
        ep.panelIdentifier === "engagement-panel-ads" ||
        ep.targetId === "engagement-panel-ads"
      ) {
        return true;
      }
      if (ep.content && isAdItem(ep.content)) {
        return true;
      }
    }
    return false;
  }

  function pruneArrayInPlace(arr) {
    if (!Array.isArray(arr)) return;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (isAdItem(arr[i])) {
        arr.splice(i, 1);
      }
    }
  }

  // Surgical uBO/Brave json-prune on player payloads (never touches BotGuard/telemetry)
  function prunePlayerResponse(pr) {
    if (!pr || typeof pr !== "object") return;
    const looksLikePlayer =
      "streamingData" in pr ||
      "videoDetails" in pr ||
      "playabilityStatus" in pr ||
      "adPlacements" in pr ||
      "playerAds" in pr ||
      "adSlots" in pr;

    if (!looksLikePlayer) return;

    if (blockPlayerAds) {
      if ("adPlacements" in pr) delete pr.adPlacements;
      if ("playerAds" in pr) delete pr.playerAds;
      if ("adSlots" in pr) delete pr.adSlots;
    }

    if (pr.auxiliaryUi && pr.auxiliaryUi.messageRenderers && typeof pr.auxiliaryUi.messageRenderers === "object") {
      if (blockPlayerAds) {
        delete pr.auxiliaryUi.messageRenderers.bkaEnforcementMessageViewModel;
        delete pr.auxiliaryUi.messageRenderers.enforcementMessageViewModel;
      }
    }
  }

  function pruneBrowseContainers(node, depth = 0, seen = new WeakSet()) {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (seen.has(node)) return;
    seen.add(node);

    if (Array.isArray(node)) {
      pruneArrayInPlace(node);
      for (let i = 0; i < node.length; i++) {
        if (node[i] && typeof node[i] === "object") {
          pruneBrowseContainers(node[i], depth + 1, seen);
        }
      }
      return;
    }

    const containerKeys = [
      "engagementPanels",
      "contents",
      "items",
      "tabs",
      "onResponseReceivedEndpoints",
      "onResponseReceivedActions"
    ];
    for (const key of containerKeys) {
      if (key in node && node[key] && typeof node[key] === "object") {
        pruneBrowseContainers(node[key], depth + 1, seen);
      }
    }
    if (node.twoColumnWatchNextResults && typeof node.twoColumnWatchNextResults === "object") {
      pruneBrowseContainers(node.twoColumnWatchNextResults, depth + 1, seen);
    }
    if (node.secondaryResults && typeof node.secondaryResults === "object") {
      pruneBrowseContainers(node.secondaryResults, depth + 1, seen);
    }
    if (node.sectionListRenderer && typeof node.sectionListRenderer === "object") {
      pruneBrowseContainers(node.sectionListRenderer, depth + 1, seen);
    }
    if (node.itemSectionRenderer && typeof node.itemSectionRenderer === "object") {
      pruneBrowseContainers(node.itemSectionRenderer, depth + 1, seen);
    }
    if (node.richGridRenderer && typeof node.richGridRenderer === "object") {
      pruneBrowseContainers(node.richGridRenderer, depth + 1, seen);
    }
    if (node.tabRenderer && typeof node.tabRenderer === "object") {
      pruneBrowseContainers(node.tabRenderer, depth + 1, seen);
    }
  }

  function sanitizePayload(data) {
    if (!data || typeof data !== "object") return data;
    if (!blockPlayerAds && !hideBannerAds) return data;

    if (Array.isArray(data)) {
      for (let i = 0; i < data.length; i++) {
        sanitizePayload(data[i]);
      }
      return data;
    }

    prunePlayerResponse(data);
    if (data.playerResponse && typeof data.playerResponse === "object") {
      prunePlayerResponse(data.playerResponse);
    }
    if (data.response && typeof data.response === "object") {
      sanitizePayload(data.response);
    }

    if (hideBannerAds) {
      pruneBrowseContainers(data);
    }
    return data;
  }

  // Chain cleanly with any existing getter/setter (e.g. Brave Shields)
  function hookGlobalProperty(propName) {
    try {
      const desc = Object.getOwnPropertyDescriptor(window, propName);
      if (desc && desc.configurable === false) return;

      const prevGet = desc && desc.get ? desc.get : null;
      const prevSet = desc && desc.set ? desc.set : null;
      let internalValue = prevGet ? prevGet.call(window) : window[propName];

      if (internalValue && typeof internalValue === "object") {
        sanitizePayload(internalValue);
      }

      Object.defineProperty(window, propName, {
        configurable: true,
        enumerable: true,
        get() {
          return prevGet ? prevGet.call(window) : internalValue;
        },
        set(nextVal) {
          const cleaned =
            nextVal && typeof nextVal === "object" ? sanitizePayload(nextVal) : nextVal;
          internalValue = cleaned;
          if (prevSet) {
            prevSet.call(window, cleaned);
          }
        }
      });
    } catch {
      // Ignore if window property cannot be hooked
    }
  }

  hookGlobalProperty("ytInitialPlayerResponse");
  hookGlobalProperty("ytInitialData");

  const AD_HINT_RE = /"adPlacements"|"playerAds"|"adSlots"|"adSlotRenderer"|"engagement-panel-ads"|"bkaEnforcementMessageViewModel"/;
  const origJsonParse = JSON.parse;

  // Patch window.fetch cleanly for YouTube API endpoints (handles ReadableStream/text/json)
  // while preserving Response.url, Response.type, Response.redirected, and valid Headers.
  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    const TARGET_ENDPOINTS = [
      "/youtubei/v1/player",
      "/youtubei/v1/next",
      "/youtubei/v1/watch",
      "/youtubei/v1/browse",
      "/youtubei/v1/search",
      "/youtubei/v1/reel/"
    ];

    const patchedFetch = async function fetch(...args) {
      const response = await origFetch.apply(this, args);
      if (!blockPlayerAds && !hideBannerAds) return response;

      try {
        const reqUrl = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
        const isTarget = TARGET_ENDPOINTS.some((ep) => reqUrl.includes(ep));
        if (!isTarget || !response.ok) return response;

        const ctype = response.headers.get("content-type") || "";
        if (!ctype.includes("application/json")) return response;

        const rawText = await response.clone().text();
        if (!AD_HINT_RE.test(rawText)) {
          return response;
        }

        const json = origJsonParse(rawText);
        sanitizePayload(json);

        const cleanHeaders = new Headers(response.headers);
        cleanHeaders.delete("content-length");
        cleanHeaders.delete("content-encoding");

        const newRes = new Response(JSON.stringify(json), {
          status: response.status,
          statusText: response.statusText,
          headers: cleanHeaders
        });

        Object.defineProperties(newRes, {
          url: { value: response.url, configurable: true },
          type: { value: response.type, configurable: true },
          redirected: { value: response.redirected, configurable: true }
        });

        return newRes;
      } catch {
        return response;
      }
    };

    nativeToStringMap.set(patchedFetch, "function fetch() { [native code] }");
    window.fetch = patchedFetch;
  }

  // Patch Response.prototype.json as secondary safety net
  const origResponseJson = Response.prototype.json;
  if (typeof origResponseJson === "function") {
    const patchedResponseJson = async function json() {
      const parsed = await origResponseJson.call(this);
      if (
        (blockPlayerAds || hideBannerAds) &&
        this.url &&
        this.url.includes("/youtubei/v1/")
      ) {
        try {
          sanitizePayload(parsed);
        } catch {
          // Never fail response parsing
        }
      }
      return parsed;
    };
    nativeToStringMap.set(patchedResponseJson, "function json() { [native code] }");
    Response.prototype.json = patchedResponseJson;
  }

  // Guarded JSON.parse (catches XHR & inline scripts without touching non-ad payloads)
  const patchedJsonParse = function parse(...args) {
    const parsed = origJsonParse.apply(this, args);
    if (
      (blockPlayerAds || hideBannerAds) &&
      typeof args[0] === "string" &&
      args[0].length > 120 &&
      AD_HINT_RE.test(args[0])
    ) {
      try {
        sanitizePayload(parsed);
      } catch {
        // Never break JSON.parse
      }
    }
    return parsed;
  };
  nativeToStringMap.set(patchedJsonParse, "function parse() { [native code] }");
  JSON.parse = patchedJsonParse;
})();
