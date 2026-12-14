(() => {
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

  const CATEGORY_META = {
    sponsor: { label: "Sponsor", color: "#22c55e" },
    selfpromo: { label: "Self-Promotion", color: "#eab308" },
    interaction: { label: "Interaction Reminder", color: "#a855f7" },
    intro: { label: "Intro", color: "#06b6d4" },
    outro: { label: "Outro", color: "#3b82f6" },
    preview: { label: "Preview / Recap", color: "#0ea5e9" },
    music_offtopic: { label: "Non-Music", color: "#f97316" },
    filler: { label: "Filler / Tangent", color: "#8b5cf6" }
  };

  const SKIP_BUTTON_SELECTORS = [
    ".ytp-skip-ad-button",
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-slot button",
    ".ytp-ad-skip-button-container button",
    "ytm-ad-skip-button button",
    "button[id^='skip-button']"
  ].join(",");

  let settings = structuredClone(DEFAULT_SETTINGS);
  let currentVideoId = null;
  let currentSegments = [];
  let bypassedUUIDs = new Set();
  let lastSkippedAtByUUID = new Map();
  let activeMuteSegmentUUID = null;
  let preMuteState = null;

  let trackedVideo = null;
  let toastTimeout = null;
  let lastUrl = location.href;

  // Ad state tracking
  let inAdSession = false;
  let adCountedInSession = false;
  let preAdMuted = false;
  let preAdPlaybackRate = 1;
  let lastSeekedAdDuration = null;

  function getEnabledCategories() {
    return Object.entries(settings.categories || {})
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key);
  }

  function extractVideoId(urlString = location.href) {
    try {
      const url = new URL(urlString);
      if (url.pathname === "/watch") {
        return url.searchParams.get("v");
      }
      const shortsMatch = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,})/);
      if (shortsMatch) return shortsMatch[1];

      const liveMatch = url.pathname.match(/^\/live\/([a-zA-Z0-9_-]{6,})/);
      if (liveMatch) return liveMatch[1];

      const embedMatch = url.pathname.match(/^\/embed\/([a-zA-Z0-9_-]{6,})/);
      if (embedMatch) return embedMatch[1];
    } catch {
      return null;
    }
    return null;
  }

  function applyBannerHidingClass() {
    const root = document.documentElement;
    if (!root) return;
    const blockPlayerAds = Boolean(settings.enabled && settings.blockYoutubeAds);
    const hideBannerAds = Boolean(settings.enabled && settings.hideAdBanners);

    root.classList.toggle("ytps-hide-ads", hideBannerAds);
    root.classList.toggle("ytps-block-player-ads", blockPlayerAds);

    try {
      localStorage.setItem(
        "ytps_prefs",
        JSON.stringify({ blockPlayerAds, hideBannerAds })
      );
    } catch {
      // Ignore storage quota or sandbox errors
    }

    window.postMessage(
      {
        source: "ytps-config",
        blockPlayerAds,
        hideBannerAds
      },
      "*"
    );
  }

  function updateBadge(text, color = "#e11d48") {
    try {
      chrome.runtime.sendMessage({ type: "SET_TAB_BADGE", text, color });
    } catch {
      // Ignore if extension context is invalidated during reload
    }
  }

  function getPlayerContainer() {
    return (
      document.querySelector("#movie_player.html5-video-player") ||
      document.querySelector(".html5-video-player")
    );
  }

  function getVideoElement() {
    const player = getPlayerContainer();
    if (player) {
      const v = player.querySelector("video.html5-main-video") || player.querySelector("video");
      if (v) return v;
    }
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function isAdPlaying(player = getPlayerContainer()) {
    if (!player) return false;
    return (
      player.classList.contains("ad-showing") ||
      player.classList.contains("ad-interrupting")
    );
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(seconds));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }

  function showSkipToast(text, undoCallback = null) {
    if (!settings.showToast) return;
    const player = getPlayerContainer() || document.body;
    if (!player) return;

    let toast = document.getElementById("ytps-skip-toast");
    if (toast) {
      toast.remove();
    }
    if (toastTimeout) {
      clearTimeout(toastTimeout);
      toastTimeout = null;
    }

    toast = document.createElement("div");
    toast.id = "ytps-skip-toast";
    toast.className = "ytps-toast";

    const label = document.createElement("span");
    label.className = "ytps-toast-text";
    label.textContent = text;
    toast.appendChild(label);

    if (typeof undoCallback === "function") {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "ytps-toast-undo";
      undoBtn.textContent = "Undo";
      undoBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        undoCallback();
        toast.remove();
      });
      toast.appendChild(undoBtn);
    }

    player.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add("ytps-toast-visible");
    });

    toastTimeout = setTimeout(() => {
      toast.classList.remove("ytps-toast-visible");
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }

  function getProgressTrack() {
    return (
      document.querySelector(".ytp-progress-list") ||
      document.querySelector(".ytp-progress-bar") ||
      document.querySelector(".ytProgressBarLineProgressBarLine") ||
      document.querySelector(".progress-bar-line") ||
      document.querySelector(".progress-bar-background")
    );
  }

  function renderProgressMarkers() {
    const existing = document.querySelector(".ytps-markers-container");
    if (!settings.enabled || !settings.skipSponsors || !settings.showProgressMarkers) {
      if (existing) existing.remove();
      return;
    }

    const progressTrack = getProgressTrack();
    const video = getVideoElement();
    if (!progressTrack || !video || !Number.isFinite(video.duration) || video.duration <= 0) {
      if (existing) existing.remove();
      return;
    }

    let container = progressTrack.querySelector(":scope > .ytps-markers-container");
    if (!container) {
      if (existing) existing.remove();
      container = document.createElement("div");
      container.className = "ytps-markers-container";
      progressTrack.appendChild(container);
    }

    container.textContent = "";
    const duration = video.duration;

    for (const seg of currentSegments) {
      const [start, end] = seg.segment;
      const clampedStart = Math.max(0, Math.min(start, duration));
      const clampedEnd = Math.max(clampedStart, Math.min(end, duration));
      if (clampedEnd <= clampedStart) continue;

      const leftPct = (clampedStart / duration) * 100;
      const widthPct = ((clampedEnd - clampedStart) / duration) * 100;

      const meta = CATEGORY_META[seg.category] || { label: seg.category, color: "#00d400" };
      const bar = document.createElement("div");
      bar.className = "ytps-marker";
      bar.style.left = `${leftPct}%`;
      bar.style.width = `${Math.max(widthPct, 0.3)}%`;
      bar.style.backgroundColor = meta.color;
      bar.title = `${meta.label} (${formatDuration(clampedEnd - clampedStart)})`;
      container.appendChild(bar);
    }
  }

  function restoreMuteIfNeeded(video) {
    if (activeMuteSegmentUUID !== null && video && preMuteState !== null) {
      video.muted = preMuteState;
    }
    activeMuteSegmentUUID = null;
    preMuteState = null;
  }

  function checkAndSkipSegments() {
    if (!settings.enabled || !settings.skipSponsors) return;
    if (!currentVideoId || currentSegments.length === 0) return;

    const player = getPlayerContainer();
    if (isAdPlaying(player)) return;

    const video = getVideoElement();
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;

    const nowTime = video.currentTime;
    const nowMs = Date.now();

    // Check if we exited an active mute segment
    if (activeMuteSegmentUUID !== null) {
      const activeMuteSeg = currentSegments.find((s) => s.UUID === activeMuteSegmentUUID);
      if (
        !activeMuteSeg ||
        nowTime < activeMuteSeg.segment[0] ||
        nowTime >= activeMuteSeg.segment[1] - 0.1
      ) {
        restoreMuteIfNeeded(video);
      }
    }

    for (const seg of currentSegments) {
      const [start, end] = seg.segment;
      const uuid = seg.UUID || `${seg.category}-${start}-${end}`;

      if (bypassedUUIDs.has(uuid)) continue;

      if (seg.actionType === "mute") {
        if (nowTime >= start && nowTime < end - 0.15) {
          if (activeMuteSegmentUUID !== uuid) {
            preMuteState = video.muted;
            activeMuteSegmentUUID = uuid;
            video.muted = true;
            const meta = CATEGORY_META[seg.category] || { label: seg.category };
            showSkipToast(`Muted: ${meta.label}`, () => {
              bypassedUUIDs.add(uuid);
              restoreMuteIfNeeded(video);
            });
          }
          break;
        }
        continue;
      }

      // Default actionType === "skip"
      if (nowTime >= start && nowTime < end - 0.35) {
        const lastSkipMs = lastSkippedAtByUUID.get(uuid) || 0;
        if (nowMs - lastSkipMs < 1500) {
          break;
        }
        lastSkippedAtByUUID.set(uuid, nowMs);

        const targetTime = Math.min(end, Math.max(0, video.duration - 0.05));
        const saved = Math.max(0, targetTime - nowTime);
        video.currentTime = targetTime;

        const meta = CATEGORY_META[seg.category] || { label: seg.category };
        showSkipToast(
          `${meta.label} skipped (${formatDuration(saved)})`,
          () => {
            bypassedUUIDs.add(uuid);
            video.currentTime = start;
          }
        );

        try {
          chrome.runtime.sendMessage({
            type: "RECORD_SKIP",
            kind: "segment",
            secondsSaved: saved
          });
        } catch {
          // Ignore
        }
        break;
      }
    }
  }

  function dismissEnforcementDialog() {
    if (!settings.enabled || (!settings.blockYoutubeAds && !settings.skipYoutubeAds)) return;
    const enforcement = document.querySelector("ytd-enforcement-message-view-model");
    if (!enforcement) return;

    const closeBtn = enforcement.querySelector(
      '#dismiss-button button, button[aria-label="Close"], yt-icon-button#close-button button'
    );
    if (closeBtn) {
      closeBtn.click();
    } else {
      const dialog = enforcement.closest("tp-yt-paper-dialog");
      if (dialog) {
        dialog.style.setProperty("display", "none", "important");
      }
      const backdrop = document.querySelector("tp-yt-iron-overlay-backdrop");
      if (backdrop) {
        backdrop.style.setProperty("display", "none", "important");
      }
    }

    const video = getVideoElement();
    if (video && video.paused && !video.ended) {
      video.play().catch(() => {});
    }
  }

  function handleYouTubeAds() {
    if (!settings.enabled || (!settings.skipYoutubeAds && !settings.blockYoutubeAds)) {
      if (inAdSession) {
        const video = getVideoElement();
        if (video) {
          video.muted = preAdMuted;
          video.playbackRate = preAdPlaybackRate;
        }
        inAdSession = false;
        adCountedInSession = false;
      }
      return;
    }

    const player = getPlayerContainer();
    const video = getVideoElement();
    const adActive = isAdPlaying(player);

    // Close overlay ad banners
    const overlayCloseBtn = document.querySelector(".ytp-ad-overlay-close-button");
    if (overlayCloseBtn && overlayCloseBtn.offsetParent !== null) {
      overlayCloseBtn.click();
    }

    // Dismiss YT Premium promo mealbars if hideAdBanners is enabled
    if (settings.hideAdBanners) {
      const mealbarDismiss = document.querySelector(
        "yt-mealbar-promo-renderer #dismiss-button button, yt-mealbar-promo-renderer yt-button-renderer#dismiss-button, ytm-mealbar-promo-renderer #dismiss-button button"
      );
      if (mealbarDismiss) {
        mealbarDismiss.click();
      }
    }

    if (adActive) {
      if (!inAdSession) {
        inAdSession = true;
        adCountedInSession = false;
        lastSeekedAdDuration = null;
        if (video) {
          preAdMuted = video.muted;
          preAdPlaybackRate =
            Number.isFinite(video.playbackRate) && video.playbackRate > 0
              ? video.playbackRate
              : 1;
        }
      }

      // Click skip ad button if available
      const skipButtons = document.querySelectorAll(SKIP_BUTTON_SELECTORS);
      let clickedSkip = false;
      for (const btn of skipButtons) {
        if (btn && btn.offsetParent !== null && !btn.disabled) {
          btn.click();
          clickedSkip = true;
        }
      }

      // Mute ad audio; fast-skip safely only in Silent Fast-Skip mode
      if (video) {
        video.muted = true;
        if (settings.blockYoutubeAds && !clickedSkip) {
          const canSeekAd =
            Number.isFinite(video.duration) &&
            video.duration > 0.4 &&
            video.duration <= 300 &&
            video.readyState >= 2 &&
            video.seekable &&
            video.seekable.length > 0;

          if (canSeekAd && lastSeekedAdDuration !== video.duration && video.currentTime < video.duration - 0.25) {
            lastSeekedAdDuration = video.duration;
            try {
              const seekEnd = video.seekable.end(video.seekable.length - 1);
              video.currentTime = Math.max(0, Math.min(video.duration - 0.05, seekEnd));
            } catch {
              // Fallback to high playbackRate
            }
          }
          if (video.playbackRate < 16) {
            try {
              video.playbackRate = 16;
            } catch {
              // Ignore rate limit errors
            }
          }
        }
      }

      if (!adCountedInSession) {
        adCountedInSession = true;
        const adDuration =
          video && Number.isFinite(video.duration) && video.duration > 0
            ? Math.min(video.duration, 30)
            : 5;
        showSkipToast("YouTube ad skipped");
        try {
          chrome.runtime.sendMessage({
            type: "RECORD_SKIP",
            kind: "ad",
            secondsSaved: adDuration
          });
        } catch {
          // Ignore
        }
      }
    } else if (inAdSession) {
      // Ad finished: restore user audio & playback rate
      if (video) {
        video.muted = preAdMuted;
        video.playbackRate = preAdPlaybackRate;
      }
      inAdSession = false;
      adCountedInSession = false;
      lastSeekedAdDuration = null;
      renderProgressMarkers();
    }
  }

  function bindVideoListeners() {
    const video = getVideoElement();
    if (!video || video === trackedVideo) return;

    trackedVideo = video;
    video.addEventListener("timeupdate", checkAndSkipSegments);
    video.addEventListener("seeking", checkAndSkipSegments);
    video.addEventListener("loadedmetadata", renderProgressMarkers);
    video.addEventListener("durationchange", renderProgressMarkers);
  }

  async function loadSegmentsForVideo(videoId, forceRefresh = false) {
    if (!videoId) {
      currentSegments = [];
      renderProgressMarkers();
      updateBadge(settings.enabled ? "" : "OFF", "#6b7280");
      return;
    }

    if (!settings.enabled || !settings.skipSponsors) {
      currentSegments = [];
      renderProgressMarkers();
      updateBadge(settings.enabled ? "" : "OFF", "#6b7280");
      return;
    }

    const categories = getEnabledCategories();
    if (categories.length === 0) {
      currentSegments = [];
      renderProgressMarkers();
      updateBadge("", "#6b7280");
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        type: "GET_SEGMENTS",
        videoId,
        categories,
        forceRefresh
      });

      // Abort if user navigated to another video while fetching
      if (videoId !== currentVideoId) return;

      if (response && response.ok && Array.isArray(response.segments)) {
        currentSegments = response.segments;
        updateBadge(currentSegments.length > 0 ? String(currentSegments.length) : "", "#e11d48");
      } else {
        currentSegments = [];
        updateBadge("", "#6b7280");
      }
    } catch {
      currentSegments = [];
    }

    renderProgressMarkers();
    checkAndSkipSegments();
  }

  function handleVideoChange(forceRefresh = false) {
    const nextVideoId = extractVideoId(location.href);
    if (nextVideoId !== currentVideoId || forceRefresh) {
      if (nextVideoId !== currentVideoId) {
        bypassedUUIDs.clear();
        lastSkippedAtByUUID.clear();
        restoreMuteIfNeeded(getVideoElement());
      }
      currentVideoId = nextVideoId;
      currentSegments = [];
      renderProgressMarkers();
      loadSegmentsForVideo(currentVideoId, forceRefresh);
    }
    bindVideoListeners();
  }

  function setupObservers() {
    window.addEventListener("yt-navigate-finish", () => handleVideoChange(false));
    window.addEventListener("yt-page-data-updated", () => handleVideoChange(false));
    window.addEventListener("popstate", () => handleVideoChange(false));

    // Periodic watcher for Shorts swiping, ad states, and dynamic player swaps
    setInterval(() => {
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        handleVideoChange(false);
      }
      bindVideoListeners();
      dismissEnforcementDialog();
      handleYouTubeAds();
      checkAndSkipSegments();

      // Re-render markers if YouTube cleared progress bar children
      if (
        currentSegments.length > 0 &&
        settings.enabled &&
        settings.skipSponsors &&
        settings.showProgressMarkers &&
        getProgressTrack() &&
        !document.querySelector(".ytps-markers-container")
      ) {
        renderProgressMarkers();
      }
    }, 250);

    // Watch DOM and player class attribute for immediate ad suppression
    const observer = new MutationObserver(() => {
      if (settings.enabled && (settings.skipYoutubeAds || settings.blockYoutubeAds)) {
        dismissEnforcementDialog();
        const player = getPlayerContainer();
        if (isAdPlaying(player)) {
          handleYouTubeAds();
        }
      }
      if (settings.enabled && settings.hideAdBanners) {
        const adPanels = document.querySelectorAll(
          'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"], ytd-ads-engagement-panel-content-renderer'
        );
        for (const el of adPanels) {
          el.style.setProperty("display", "none", "important");
        }
      }
    });

    const attachObserver = () => {
      const target = document.body || document.documentElement;
      if (target) {
        observer.observe(target, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class"]
        });
      }
    };

    if (document.body) {
      attachObserver();
    } else {
      window.addEventListener("DOMContentLoaded", attachObserver, { once: true });
    }
  }

  async function checkUpdateNotice() {
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_UPDATE_STATUS" });
      const info = res && res.ok ? res.updateInfo : null;
      if (!info || !info.hasUpdate || !info.latestVersion) return;

      const { dismissedUpdateVersion } = await chrome.storage.local.get({
        dismissedUpdateVersion: ""
      });
      if (dismissedUpdateVersion === info.latestVersion) return;
      if (document.getElementById("ytps-update-toast")) return;

      const isFirefox = navigator.userAgent.toLowerCase().includes("firefox");
      const assets = Array.isArray(info.assets) ? info.assets : [];
      const preferred = assets.find((a) =>
        isFirefox ? a.name.endsWith("-firefox.zip") : a.name.endsWith("-chrome.zip")
      );
      const url = (preferred && preferred.url) || info.releaseUrl || "https://github.com/marsel-hash/yt-skip-pro/releases";

      const box = document.createElement("div");
      box.id = "ytps-update-toast";
      box.className = "ytps-update-toast";

      const msg = document.createElement("span");
      msg.textContent = `YT Skip Pro v${info.latestVersion} available`;

      const link = document.createElement("a");
      link.className = "ytps-update-link";
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Download";
      link.addEventListener("click", () => {
        chrome.storage.local.set({ dismissedUpdateVersion: info.latestVersion }).catch(() => {});
        box.remove();
      });

      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "ytps-update-dismiss";
      dismiss.textContent = "Dismiss";
      dismiss.addEventListener("click", () => {
        chrome.storage.local.set({ dismissedUpdateVersion: info.latestVersion }).catch(() => {});
        box.remove();
      });

      box.appendChild(msg);
      box.appendChild(link);
      box.appendChild(dismiss);
      (document.body || document.documentElement).appendChild(box);
    } catch {
      // Ignore update notice errors
    }
  }

  async function init() {
    try {
      const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      settings = {
        ...DEFAULT_SETTINGS,
        ...stored,
        categories: {
          ...DEFAULT_SETTINGS.categories,
          ...(stored.categories || {})
        }
      };
    } catch {
      settings = structuredClone(DEFAULT_SETTINGS);
    }

    if (settings.blockYoutubeAds && settings.skipYoutubeAds) {
      settings.skipYoutubeAds = false;
    }

    applyBannerHidingClass();
    setupObservers();

    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", () => {
        handleVideoChange(false);
        checkUpdateNotice();
      }, { once: true });
    } else {
      handleVideoChange(false);
      checkUpdateNotice();
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    let categoriesChanged = false;
    for (const [key, change] of Object.entries(changes)) {
      if (key === "categories") {
        settings.categories = {
          ...DEFAULT_SETTINGS.categories,
          ...(change.newValue || {})
        };
        categoriesChanged = true;
      } else {
        settings[key] = change.newValue;
      }
    }
    applyBannerHidingClass();

    if (categoriesChanged || changes.enabled || changes.skipSponsors) {
      loadSegmentsForVideo(currentVideoId, false);
    }
    if (changes.showProgressMarkers) {
      renderProgressMarkers();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "GET_PAGE_STATUS") {
      sendResponse({
        videoId: currentVideoId,
        isYouTubeVideo: Boolean(currentVideoId),
        segmentCount: currentSegments.length,
        segments: currentSegments.map((s) => ({
          category: s.category,
          label: (CATEGORY_META[s.category] || { label: s.category }).label,
          color: (CATEGORY_META[s.category] || { color: "#00d400" }).color,
          start: s.segment[0],
          end: s.segment[1],
          actionType: s.actionType
        })),
        adActive: isAdPlaying()
      });
      return false;
    }

    if (message.type === "REFRESH_SEGMENTS") {
      handleVideoChange(true);
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  init();
})();
