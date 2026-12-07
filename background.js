const DEFAULT_SETTINGS = {
  enabled: true,
  skipSponsors: true,
  skipYoutubeAds: false,
  blockYoutubeAds: true,
  hideAdBanners: true,
  showToast: true,
  showProgressMarkers: true,
  categories: {
    sponsor: true,
    selfpromo: true,
    interaction: true,
    intro: true,
    outro: true,
    preview: true,
    music_offtopic: true,
    filler: false
  }
};

const DEFAULT_STATS = {
  segmentsSkipped: 0,
  adsSkipped: 0,
  timeSavedSeconds: 0
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const REPO_RELEASES_API = "https://api.github.com/repos/marsel-hash/yt-skip-pro/releases/latest";
const REPO_RELEASES_PAGE = "https://github.com/marsel-hash/yt-skip-pro/releases";
const segmentCache = new Map();
const inflightRequests = new Map();
let statsQueue = Promise.resolve();
let inflightUpdateCheck = null;

function compareSemver(a, b) {
  const pa = String(a || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

async function applyGlobalUpdateBadge(hasUpdate) {
  try {
    if (hasUpdate) {
      await chrome.action.setBadgeText({ text: "NEW" });
      await chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" });
    } else {
      await chrome.action.setBadgeText({ text: "" });
    }
  } catch {
    // Ignore badge errors
  }
}

async function checkForUpdates(force = false) {
  const currentVersion = chrome.runtime.getManifest().version;
  const stored = await chrome.storage.local.get({ updateInfo: null });
  const cached = stored.updateInfo;

  if (
    !force &&
    cached &&
    cached.currentVersion === currentVersion &&
    typeof cached.checkedAt === "number" &&
    Date.now() - cached.checkedAt < UPDATE_CHECK_INTERVAL_MS
  ) {
    await applyGlobalUpdateBadge(Boolean(cached.hasUpdate));
    return cached;
  }

  if (inflightUpdateCheck) {
    return inflightUpdateCheck;
  }

  inflightUpdateCheck = (async () => {
    try {
      const response = await fetch(REPO_RELEASES_API, {
        method: "GET",
        headers: { Accept: "application/vnd.github+json" }
      });
      if (!response.ok) {
        return cached || {
          checkedAt: Date.now(),
          currentVersion,
          latestVersion: currentVersion,
          hasUpdate: false,
          releaseUrl: REPO_RELEASES_PAGE,
          assets: []
        };
      }
      const data = await response.json();
      const latestVersion = String(data.tag_name || currentVersion).replace(/^v/i, "");
      const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
      const assets = Array.isArray(data.assets)
        ? data.assets.map((a) => ({ name: a.name, url: a.browser_download_url }))
        : [];

      const updateInfo = {
        checkedAt: Date.now(),
        currentVersion,
        latestVersion,
        hasUpdate,
        releaseUrl: data.html_url || REPO_RELEASES_PAGE,
        assets
      };
      await chrome.storage.local.set({ updateInfo });
      await applyGlobalUpdateBadge(hasUpdate);
      return updateInfo;
    } catch {
      return cached || {
        checkedAt: Date.now(),
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl: REPO_RELEASES_PAGE,
        assets: []
      };
    } finally {
      inflightUpdateCheck = null;
    }
  })();

  return inflightUpdateCheck;
}

async function syncAdblockRuleset() {
  try {
    const { enabled, blockYoutubeAds } = await chrome.storage.sync.get({
      enabled: true,
      blockYoutubeAds: true
    });
    const active = Boolean(enabled && blockYoutubeAds);
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: active ? ["adblock_rules"] : [],
      disableRulesetIds: active ? [] : ["adblock_rules"]
    });
  } catch {
    // Ignore if declarativeNetRequest API is unavailable
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existingSync = await chrome.storage.sync.get(null);
  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...existingSync,
    categories: {
      ...DEFAULT_SETTINGS.categories,
      ...(existingSync.categories || {})
    }
  };
  if (mergedSettings.blockYoutubeAds && mergedSettings.skipYoutubeAds) {
    mergedSettings.skipYoutubeAds = false;
  }
  await chrome.storage.sync.set(mergedSettings);

  const existingLocal = await chrome.storage.local.get(null);
  if (typeof existingLocal.segmentsSkipped !== "number") {
    await chrome.storage.local.set(DEFAULT_STATS);
  }
  await syncAdblockRuleset();
  checkForUpdates(true);
});

chrome.runtime.onStartup.addListener(() => {
  syncAdblockRuleset();
  checkForUpdates(false);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && (changes.enabled || changes.blockYoutubeAds)) {
    syncAdblockRuleset();
  }
});

async function sha256Prefix(text, length = 4) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, length);
}

async function fetchSponsorSegments(videoId, categories, forceRefresh = false) {
  if (!videoId || !Array.isArray(categories) || categories.length === 0) {
    return { ok: true, segments: [] };
  }

  const sortedCats = [...categories].sort();
  const cacheKey = `${videoId}:${sortedCats.join(",")}`;

  if (!forceRefresh) {
    const cached = segmentCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return { ok: true, segments: cached.segments };
    }
    if (inflightRequests.has(cacheKey)) {
      return inflightRequests.get(cacheKey);
    }
  }

  const promise = (async () => {
    try {
      const prefix = await sha256Prefix(videoId, 4);
      const params = new URLSearchParams({
        service: "YouTube",
        categories: JSON.stringify(sortedCats),
        actionTypes: JSON.stringify(["skip", "mute"])
      });

      const url = `https://sponsor.ajay.app/api/skipSegments/${prefix}?${params.toString()}`;
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" }
      });

      if (response.status === 404) {
        segmentCache.set(cacheKey, { timestamp: Date.now(), segments: [] });
        return { ok: true, segments: [] };
      }

      if (!response.ok) {
        return { ok: false, error: `HTTP ${response.status}`, segments: [] };
      }

      const payload = await response.json();
      let segments = [];

      if (Array.isArray(payload)) {
        const videoEntry = payload.find((entry) => entry && entry.videoID === videoId);
        if (videoEntry && Array.isArray(videoEntry.segments)) {
          segments = videoEntry.segments
            .filter(
              (seg) =>
                seg &&
                Array.isArray(seg.segment) &&
                seg.segment.length === 2 &&
                typeof seg.segment[0] === "number" &&
                typeof seg.segment[1] === "number" &&
                seg.segment[1] > seg.segment[0]
            )
            .sort((a, b) => a.segment[0] - b.segment[0]);
        }
      }

      segmentCache.set(cacheKey, { timestamp: Date.now(), segments });
      return { ok: true, segments };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        segments: []
      };
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, promise);
  return promise;
}

function recordSkip(kind, secondsSaved) {
  const safeSeconds =
    typeof secondsSaved === "number" && Number.isFinite(secondsSaved) && secondsSaved > 0
      ? secondsSaved
      : 0;

  statsQueue = statsQueue.then(async () => {
    const current = await chrome.storage.local.get(DEFAULT_STATS);
    const next = {
      segmentsSkipped: current.segmentsSkipped + (kind === "segment" ? 1 : 0),
      adsSkipped: current.adsSkipped + (kind === "ad" ? 1 : 0),
      timeSavedSeconds: current.timeSavedSeconds + safeSeconds
    };
    await chrome.storage.local.set(next);
    return next;
  });

  return statsQueue;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") {
    return false;
  }

  if (message.type === "GET_SEGMENTS") {
    fetchSponsorSegments(message.videoId, message.categories, Boolean(message.forceRefresh))
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, error: String(err), segments: [] }));
    return true;
  }

  if (message.type === "RECORD_SKIP") {
    recordSkip(message.kind, message.secondsSaved)
      .then((stats) => sendResponse({ ok: true, stats }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === "SET_TAB_BADGE") {
    const tabId = sender?.tab?.id;
    if (typeof tabId === "number") {
      (async () => {
        const stored = await chrome.storage.local.get({ updateInfo: null });
        const hasUpdate = Boolean(stored.updateInfo?.hasUpdate);
        let text = message.text ? String(message.text) : "";
        let color = message.color || "#e11d48";
        if (!text && hasUpdate) {
          text = "NEW";
          color = "#f59e0b";
        }
        chrome.action.setBadgeText({ tabId, text }).catch(() => {});
        if (text) {
          chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
        }
      })();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "GET_UPDATE_STATUS" || message.type === "CHECK_UPDATE") {
    checkForUpdates(message.type === "CHECK_UPDATE")
      .then((updateInfo) => sendResponse({ ok: true, updateInfo }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === "RESET_STATS") {
    statsQueue = statsQueue.then(async () => {
      await chrome.storage.local.set(DEFAULT_STATS);
      return DEFAULT_STATS;
    });
    statsQueue
      .then((stats) => sendResponse({ ok: true, stats }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
