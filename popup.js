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

const els = {
  enabledToggle: document.getElementById("enabledToggle"),
  statusBadge: document.getElementById("statusBadge"),
  statSegments: document.getElementById("statSegments"),
  statAds: document.getElementById("statAds"),
  statTime: document.getElementById("statTime"),
  videoStatus: document.getElementById("videoStatus"),
  segmentList: document.getElementById("segmentList"),
  refreshBtn: document.getElementById("refreshBtn"),
  skipSponsorsToggle: document.getElementById("skipSponsorsToggle"),
  blockYoutubeAdsToggle: document.getElementById("blockYoutubeAdsToggle"),
  skipYoutubeAdsToggle: document.getElementById("skipYoutubeAdsToggle"),
  hideAdBannersToggle: document.getElementById("hideAdBannersToggle"),
  showProgressMarkersToggle: document.getElementById("showProgressMarkersToggle"),
  showToastToggle: document.getElementById("showToastToggle"),
  resetStatsBtn: document.getElementById("resetStatsBtn"),
  checkUpdateBtn: document.getElementById("checkUpdateBtn"),
  updateBanner: document.getElementById("updateBanner"),
  updateTitle: document.getElementById("updateTitle"),
  updateSub: document.getElementById("updateSub"),
  updateLink: document.getElementById("updateLink"),
  versionLabel: document.getElementById("versionLabel"),
  catCheckboxes: document.querySelectorAll("input[data-cat]")
};

function formatTimeSaved(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  if (mins < 60) {
    const rem = s % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

function formatTimestamp(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

function renderStatusBadge(enabled) {
  els.statusBadge.textContent = enabled ? "Active" : "Disabled";
  els.statusBadge.classList.toggle("off", !enabled);
}

function renderStats(stats) {
  els.statSegments.textContent = String(stats.segmentsSkipped || 0);
  els.statAds.textContent = String(stats.adsSkipped || 0);
  els.statTime.textContent = formatTimeSaved(stats.timeSavedSeconds || 0);
}

async function loadSettings() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const settings = {
    ...DEFAULT_SETTINGS,
    ...stored,
    categories: {
      ...DEFAULT_SETTINGS.categories,
      ...(stored.categories || {})
    }
  };

  if (settings.blockYoutubeAds && settings.skipYoutubeAds) {
    settings.skipYoutubeAds = false;
  }

  els.enabledToggle.checked = Boolean(settings.enabled);
  els.skipSponsorsToggle.checked = Boolean(settings.skipSponsors);
  els.blockYoutubeAdsToggle.checked = Boolean(settings.blockYoutubeAds);
  els.skipYoutubeAdsToggle.checked = Boolean(settings.skipYoutubeAds);
  els.hideAdBannersToggle.checked = Boolean(settings.hideAdBanners);
  els.showProgressMarkersToggle.checked = Boolean(settings.showProgressMarkers);
  els.showToastToggle.checked = Boolean(settings.showToast);

  renderStatusBadge(settings.enabled);

  for (const checkbox of els.catCheckboxes) {
    const cat = checkbox.dataset.cat;
    checkbox.checked = Boolean(settings.categories[cat]);
  }
}

async function loadStats() {
  const stats = await chrome.storage.local.get(DEFAULT_STATS);
  renderStats(stats);
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

async function refreshPageStatus() {
  const tab = await getActiveTab();
  els.segmentList.textContent = "";

  if (!tab || !tab.id || !tab.url || !tab.url.includes("youtube.com")) {
    els.videoStatus.textContent = "Open a YouTube video to inspect sponsor segments.";
    return;
  }

  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_STATUS" });
    if (!res || !res.isYouTubeVideo) {
      els.videoStatus.textContent = "No active video detected.";
      return;
    }

    if (res.segments.length === 0) {
      els.videoStatus.textContent = `Video ${res.videoId}: No sponsor segments reported.`;
      return;
    }

    els.videoStatus.textContent = `Video ${res.videoId}: ${res.segments.length} segment(s) detected`;
    for (const seg of res.segments) {
      const li = document.createElement("li");
      li.className = "segment-item";

      const left = document.createElement("div");
      left.className = "segment-left";

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.backgroundColor = seg.color || "#00d400";

      const name = document.createElement("span");
      name.textContent = seg.label;

      left.appendChild(dot);
      left.appendChild(name);

      const time = document.createElement("span");
      time.className = "segment-time";
      time.textContent = `${formatTimestamp(seg.start)} - ${formatTimestamp(seg.end)}`;

      li.appendChild(left);
      li.appendChild(time);
      els.segmentList.appendChild(li);
    }
  } catch {
    els.videoStatus.textContent = "Reload the YouTube tab to connect the extension.";
  }
}

function pickPlatformDownloadUrl(updateInfo) {
  if (!updateInfo) return "https://github.com/marsel-hash/yt-skip-pro/releases";
  const isFirefox = navigator.userAgent.toLowerCase().includes("firefox");
  const assets = Array.isArray(updateInfo.assets) ? updateInfo.assets : [];
  const preferred = assets.find((a) =>
    isFirefox ? a.name.endsWith("-firefox.zip") : a.name.endsWith("-chrome.zip")
  );
  return (preferred && preferred.url) || updateInfo.releaseUrl || "https://github.com/marsel-hash/yt-skip-pro/releases";
}

function renderUpdateBanner(updateInfo) {
  const version = chrome.runtime.getManifest().version;
  els.versionLabel.textContent = `v${version} · SponsorBlock`;
  if (updateInfo && updateInfo.hasUpdate) {
    els.updateBanner.classList.remove("hidden");
    els.updateTitle.textContent = `Update v${updateInfo.latestVersion} available!`;
    els.updateSub.textContent = `You are on v${updateInfo.currentVersion}. Download the latest build.`;
    els.updateLink.href = pickPlatformDownloadUrl(updateInfo);
  } else {
    els.updateBanner.classList.add("hidden");
  }
}

async function checkUpdates(force = false) {
  try {
    const res = await chrome.runtime.sendMessage({
      type: force ? "CHECK_UPDATE" : "GET_UPDATE_STATUS"
    });
    if (res && res.ok) {
      renderUpdateBanner(res.updateInfo);
      return res.updateInfo;
    }
  } catch {
    // Ignore
  }
  return null;
}

function bindEvents() {
  els.enabledToggle.addEventListener("change", async () => {
    const enabled = els.enabledToggle.checked;
    renderStatusBadge(enabled);
    await chrome.storage.sync.set({ enabled });
  });

  els.blockYoutubeAdsToggle.addEventListener("change", async () => {
    const blockOn = els.blockYoutubeAdsToggle.checked;
    if (blockOn) {
      els.skipYoutubeAdsToggle.checked = false;
      await chrome.storage.sync.set({ blockYoutubeAds: true, skipYoutubeAds: false });
    } else {
      await chrome.storage.sync.set({ blockYoutubeAds: false });
    }
  });

  els.skipYoutubeAdsToggle.addEventListener("change", async () => {
    const skipOn = els.skipYoutubeAdsToggle.checked;
    if (skipOn) {
      els.blockYoutubeAdsToggle.checked = false;
      await chrome.storage.sync.set({ skipYoutubeAds: true, blockYoutubeAds: false });
    } else {
      await chrome.storage.sync.set({ skipYoutubeAds: false });
    }
  });

  const simpleToggles = [
    [els.skipSponsorsToggle, "skipSponsors"],
    [els.hideAdBannersToggle, "hideAdBanners"],
    [els.showProgressMarkersToggle, "showProgressMarkers"],
    [els.showToastToggle, "showToast"]
  ];

  for (const [el, key] of simpleToggles) {
    el.addEventListener("change", async () => {
      await chrome.storage.sync.set({ [key]: el.checked });
    });
  }

  for (const checkbox of els.catCheckboxes) {
    checkbox.addEventListener("change", async () => {
      const stored = await chrome.storage.sync.get({ categories: DEFAULT_SETTINGS.categories });
      const nextCategories = {
        ...DEFAULT_SETTINGS.categories,
        ...(stored.categories || {}),
        [checkbox.dataset.cat]: checkbox.checked
      };
      await chrome.storage.sync.set({ categories: nextCategories });
      setTimeout(refreshPageStatus, 250);
    });
  }

  els.refreshBtn.addEventListener("click", async () => {
    const tab = await getActiveTab();
    if (tab && tab.id) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: "REFRESH_SEGMENTS" });
        setTimeout(refreshPageStatus, 400);
      } catch {
        refreshPageStatus();
      }
    }
  });

  els.checkUpdateBtn.addEventListener("click", async () => {
    els.checkUpdateBtn.textContent = "Checking...";
    const info = await checkUpdates(true);
    if (info && info.hasUpdate) {
      els.checkUpdateBtn.textContent = `v${info.latestVersion} Found`;
    } else {
      els.checkUpdateBtn.textContent = "Up to date";
      setTimeout(() => {
        els.checkUpdateBtn.textContent = "Check Updates";
      }, 2000);
    }
  });

  els.resetStatsBtn.addEventListener("click", async () => {
    const res = await chrome.runtime.sendMessage({ type: "RESET_STATS" });
    if (res && res.ok) {
      renderStats(res.stats);
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") {
      loadStats();
    }
  });
}

(async () => {
  await loadSettings();
  await loadStats();
  bindEvents();
  await Promise.all([refreshPageStatus(), checkUpdates(false)]);
})();
