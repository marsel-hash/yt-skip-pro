# Contributing to YT Skip Pro

Thank you for considering contributing to **YT Skip Pro**! Contributions, bug reports, and feature ideas are always welcome.

## How to Contribute

1. **Fork** the repository and create a new branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. **Load locally in Chrome** to test your changes:
   - Open `chrome://extensions/`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the project root folder
3. **Verify your changes**:
   - Ensure `manifest.json` and `rules.json` are valid JSON
   - Test both player ad blocking, sidebar ad hiding, and SponsorBlock skipping on YouTube watch pages and Shorts
   - Keep code clean, readable, and dependency-free
4. **Open a Pull Request** with a clear description of what changed and why.

## Reporting Issues

If you spot an ad format or YouTube layout change that slips through:
- Open an issue with the YouTube URL type (watch, live, Shorts) and a screenshot if possible.
