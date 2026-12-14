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

  const PLAYER_AD_HINT_RE = /"adPlacements"|"playerAds"|"adSlots"|"bkaEnforcementMessageViewModel"|"enforcementMessageViewModel"/;

  // Surgical uBO/Brave json-prune strictly on player payloads (never touches BotGuard/telemetry)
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

    if (
      blockPlayerAds &&
      pr.auxiliaryUi &&
      pr.auxiliaryUi.messageRenderers &&
      typeof pr.auxiliaryUi.messageRenderers === "object"
    ) {
      delete pr.auxiliaryUi.messageRenderers.bkaEnforcementMessageViewModel;
      delete pr.auxiliaryUi.messageRenderers.enforcementMessageViewModel;
    }
  }

  function sanitizePayload(data) {
    if (!data || typeof data !== "object" || !blockPlayerAds) return data;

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
    return data;
  }

  // Chain cleanly with any existing getter/setter (e.g. Brave Shields)
  function hookPlayerGlobal(propName) {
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

  hookPlayerGlobal("ytInitialPlayerResponse");

  const origJsonParse = JSON.parse;

  function isPlayerApiUrl(url) {
    return Boolean(
      url &&
      (url.includes("/youtubei/v1/player") || url.includes("/youtubei/v1/watch"))
    );
  }

  // Patch Response.prototype.json only for player/watch responses (no window.fetch hook)
  const origResponseJson = Response.prototype.json;
  if (typeof origResponseJson === "function") {
    Response.prototype.json = async function json() {
      const parsed = await origResponseJson.call(this);
      if (blockPlayerAds && isPlayerApiUrl(this.url)) {
        try {
          sanitizePayload(parsed);
        } catch {
          // Never fail response parsing
        }
      }
      return parsed;
    };
  }

  // Patch Response.prototype.text only for player/watch responses containing ad keys
  const origResponseText = Response.prototype.text;
  if (typeof origResponseText === "function") {
    Response.prototype.text = async function text() {
      const raw = await origResponseText.call(this);
      if (
        blockPlayerAds &&
        isPlayerApiUrl(this.url) &&
        raw.length > 120 &&
        PLAYER_AD_HINT_RE.test(raw)
      ) {
        try {
          const parsed = origJsonParse(raw);
          sanitizePayload(parsed);
          return JSON.stringify(parsed);
        } catch {
          return raw;
        }
      }
      return raw;
    };
  }

  // Guarded JSON.parse (catches XHR & inline scripts without touching non-ad payloads)
  JSON.parse = function parse(...args) {
    const parsed = origJsonParse.apply(this, args);
    if (
      blockPlayerAds &&
      typeof args[0] === "string" &&
      args[0].length > 120 &&
      PLAYER_AD_HINT_RE.test(args[0])
    ) {
      try {
        sanitizePayload(parsed);
      } catch {
        // Never break JSON.parse
      }
    }
    return parsed;
  };
})();
