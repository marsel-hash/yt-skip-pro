<div align="center">
  <img src="icons/icon128.png" alt="YT Skip Pro Logo" width="84" />
  <h1>YT Skip Pro — YouTube Ad Blocker &amp; Sponsor Skipper</h1>
  <p><strong>Block YouTube ads before they play and automatically skip in-video sponsors, self-promotions, intros/outros, and reminders 100% free &amp; open-source.</strong></p>

  <p>
    <a href="https://github.com/marsel-hash/yt-skip-pro/releases"><img src="https://img.shields.io/github/v/release/marsel-hash/yt-skip-pro?style=flat-square&color=e11d48" alt="Latest Release" /></a>
    <a href="https://github.com/marsel-hash/yt-skip-pro/stargazers"><img src="https://img.shields.io/github/stars/marsel-hash/yt-skip-pro?style=flat-square&color=facc15" alt="GitHub Stars" /></a>
    <a href="https://github.com/marsel-hash/yt-skip-pro/commits/main"><img src="https://img.shields.io/github/last-commit/marsel-hash/yt-skip-pro?style=flat-square&color=38bdf8" alt="Last Commit" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/marsel-hash/yt-skip-pro?style=flat-square&color=22c55e" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Chrome%20%7C%20Firefox-Manifest%20V3-7c3aed?style=flat-square" alt="Manifest V3" />
  </p>

  <img src="docs/screenshots/hero-preview.png" alt="YT Skip Pro Preview" width="100%" />

  <br /><br />

  <p>
    <a href="https://saweria.co/glizzyv2"><img src="https://img.shields.io/badge/☕_Support_This_Project-Donate_on_Saweria-f59e0b?style=for-the-badge" alt="Donate on Saweria" /></a>
    &nbsp;
    <a href="https://www.paypal.com/donate/?business=musanursyuhada44%40gmail.com&item_name=Support+YT+Skip+Pro&currency_code=USD"><img src="https://img.shields.io/badge/Donate-PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate with PayPal" /></a>
  </p>
</div>

---

## Why YT Skip Pro?

Watching a 10-minute video shouldn't start with double pre-roll ads, sidebar banners, and a 60-second sponsor read. **YT Skip Pro** combines **network-level + payload-level ad blocking** (plus an optional **Skip-Only** mode) with **privacy-preserving SponsorBlock skipping** for **Chrome** and **Firefox Desktop**.

## Key Features

- **Pre-Load Ad Blocking or Skip-Only Mode**
  - Blocks ad servers and ad tracking endpoints at the network level via `declarativeNetRequest` (`rules.json`).
  - Strips `adPlacements`, `playerAds`, `adSlots`, and `engagement-panel-ads` directly from YouTube's player responses before the player renders them (`inject.js`).
  - Prefer not to block ads? Toggle off **Block Ads Before Load** and keep **Auto-Skip YouTube Ads (Skip-Only)** enabled to skip ads automatically without triggering anti-adblock checks.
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
- **Built-In Update Checker**
  - Periodically checks GitHub Releases and notifies you via toolbar badge, popup banner, and a one-time YouTube toast whenever a newer version is released.

---

## Installation

### Chrome / Edge / Brave (Desktop)
1. Download `yt-skip-pro-v*-chrome.zip` from [**GitHub Releases**](https://github.com/marsel-hash/yt-skip-pro/releases).
2. Extract the `.zip` archive to a folder on your computer.
3. Open `chrome://extensions/` and enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).

### Firefox (Desktop)
1. Download `yt-skip-pro-v*-firefox.zip` from [**GitHub Releases**](https://github.com/marsel-hash/yt-skip-pro/releases) and extract it.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on...** and select `manifest.json` from the extracted folder.
4. *(Optional)* To install permanently without signing, use **Firefox Developer Edition** or **Nightly** with `xpinstall.signatures.required` set to `false` in `about:config` and open the `.xpi` package.

---

## Architecture Overview

| File | Role |
|---|---|
| `manifest.json` | Chrome Manifest V3 configuration (`storage`, `declarativeNetRequest`) |
| `manifest.firefox.json` | Firefox Desktop (`gecko >= 128.0`) MV3 manifest |
| `scripts/build.ps1` | Packages clean Chrome `.zip` and Firefox `.zip` / `.xpi` builds |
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

## Support

> [!TIP]
> If **YT Skip Pro** saves you time on YouTube, consider giving this repository a ⭐ or supporting its development via Saweria or PayPal (`musanursyuhada44@gmail.com`)!
>
> <a href="https://saweria.co/glizzyv2"><img src="https://img.shields.io/badge/☕_Support_on_Saweria-Donate_Now-f59e0b?style=for-the-badge" alt="Donate on Saweria" /></a>
> &nbsp;
> <a href="https://www.paypal.com/donate/?business=musanursyuhada44%40gmail.com&item_name=Support+YT+Skip+Pro&currency_code=USD"><img src="https://img.shields.io/badge/Donate-PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate with PayPal" /></a>
