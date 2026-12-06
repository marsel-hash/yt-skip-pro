# YT Skip Pro — YouTube Auto-Skip Sponsor & Ads

A lightweight Chrome Extension (Manifest V3) that automatically skips in-video sponsor segments, self-promotions, intros/outros, interaction reminders, and YouTube ads.

## Features
- **Auto-Skip Sponsors & In-Video Promos**: Uses the privacy-preserving SponsorBlock API (SHA-256 hash prefix lookup) to detect and skip or mute sponsored segments automatically.
- **Granular Segment Categories**: Toggle skipping for Sponsor, Self-Promotion, Subscribe/Like Reminders, Intro, Outro, Preview/Recap, Non-Music Sections, and Filler/Tangent.
- **Auto-Skip YouTube Player Ads**: Automatically clicks Skip Ad buttons, mutes and fast-forwards unskippable ad segments, and dismisses overlay ads.
- **Hide Ad Banners & Feed Promos**: Removes feed, search, companion, and banner ads across YouTube.
- **Native Progress Bar Markers & Toast Notifications**: Renders color-coded segment markers seamlessly inside YouTube's progress bar track and displays a compact in-player toast with an **Undo** button.
- **Statistics**: Tracks total segments skipped, ads skipped, and estimated time saved.

## Installation
1. Download the latest `yt-skip-pro-v*.zip` from the [**Releases**](https://github.com/marsel-hash/yt-skip-pro/releases) page.
2. Extract the downloaded `.zip` file to a folder on your computer.
3. Open Google Chrome and navigate to `chrome://extensions/`.
4. Enable **Developer mode** in the top-right corner.
5. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
6. Open or reload YouTube and click the **YT Skip Pro** toolbar icon to customize your preferences.
