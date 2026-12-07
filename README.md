<div align="center">
  <img src="icons/icon128.png" alt="YT Skip Pro Logo" width="84" />
  <h1>YT Skip Pro — YouTube Ad Blocker &amp; Sponsor Skipper</h1>
  <p><strong>Block YouTube ads before they play and automatically skip in-video sponsors, self-promotions, intros/outros, and reminders — 100% free &amp; open-source.</strong></p>

  <p>
    <a href="https://github.com/marsel-hash/yt-skip-pro/releases">
      <img src="https://img.shields.io/github/v/release/marsel-hash/yt-skip-pro?style=flat-square&color=e11d48" alt="Latest Release" />
    </a>
    <a href="https://github.com/marsel-hash/yt-skip-pro/stargazers">
      <img src="https://img.shields.io/github/stars/marsel-hash/yt-skip-pro?style=flat-square&color=facc15" alt="GitHub Stars" />
    </a>
    <a href="https://github.com/marsel-hash/yt-skip-pro/commits/main">
      <img src="https://img.shields.io/github/last-commit/marsel-hash/yt-skip-pro?style=flat-square&color=38bdf8" alt="Last Commit" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/github/license/marsel-hash/yt-skip-pro?style=flat-square&color=22c55e" alt="MIT License" />
    </a>
    <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-7c3aed?style=flat-square" alt="Manifest V3" />
  </p>

  <img src="docs/screenshots/hero-preview.png" alt="YT Skip Pro Preview" width="100%" />
</div>

---

## Why YT Skip Pro?

Watching a 10-minute video shouldn't start with double pre-roll ads, sidebar banners, and a 60-second sponsor read. **YT Skip Pro** combines **network-level + payload-level ad blocking** with **privacy-preserving SponsorBlock skipping** inside a lightweight, zero-dependency Chrome Extension.

## Key Features

- **Pre-Load Ad Blocking (No Waiting to Skip)**
  - Blocks ad servers and ad tracking endpoints at the network level via Chrome `declarativeNetRequest` (`rules.json`).
  - Strips `adPlacements`, `playerAds`, `adSlots`, and `engagement-panel-ads` directly from YouTube's player responses before the player renders them (`inject.js`).
  - Includes an instant fallback suppressor if an edge-case ad attempts to start.
- **Clean Sidebar & Feed Experience**
  - Removes top-right sidebar sponsored panels (above Live Chat / Up Next), feed ads, search promos, companion cards, and YouTube Premium promo popups.
- **Auto-Skip In-Video Sponsors & Promos**
  - Powered by the [SponsorBlock API](https://sponsor.ajay.app/) using **SHA-256 4-character hash prefix lookups** so your full video IDs are never sent in plaintext.
- **8 Toggleable Segment Categories**
  - `Sponsor`, `Self-Promotion`, `Subscribe/Like Reminders`, `Intro`, `Outro`, `Preview/Recap`, `Non-Music`, and `Filler/Tangent`.
- **Native Timeline Markers & Undo Toast**
  - Renders color-coded segment bars seamlessly inside YouTube's progress bar track (`.ytp-progress-list`) and shows a compact toast with a one-click **Undo** button.
- **Live Time-Saved Statistics**
  - Tracks total sponsor segments skipped, ads blocked/skipped, and estimated time saved.

---

## Installation (No Coding Required)

1. Download the latest `yt-skip-pro-v*.zip` from [**GitHub Releases**](https://github.com/marsel-hash/yt-skip-pro/releases).
2. Extract the downloaded `.zip` archive to a folder on your computer.
3. Open Google Chrome and navigate to `chrome://extensions/`.
4. Enable **Developer mode** in the top-right corner.
5. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
6. Reload YouTube and click the **YT Skip Pro** icon in your toolbar to customize your preferences.

---

## Architecture Overview

| File | Role |
|---|---|
| `manifest.json` | Manifest V3 extension configuration (`storage`, `declarativeNetRequest`) |
| `rules.json` | Native MV3 network blocking rules for YouTube & Google ad endpoints |
| `inject.js` | `MAIN`-world script sanitizing `ytInitialPlayerResponse`, `ytInitialData`, `fetch`, and `JSON.parse` |
| `content.js` | YouTube SPA watcher, SponsorBlock segment skipper, timeline markers, and ad fallback |
| `background.js` | Service worker managing SponsorBlock SHA-256 caching, stats, and dynamic ruleset toggles |
| `styles.css` | CSS rules hiding sidebar/feed/companion ad slots and rendering timeline markers/toasts |
| `popup.*` | Extension popup dashboard with live detected segments, category filters, and stats |

---

## Contributing

Contributions, bug reports, and ideas are welcome! Please check [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).

---

> If you find this project helpful, please consider giving it a ⭐!
