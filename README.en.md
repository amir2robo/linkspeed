<div align="center">

![LinkSpeed Icon](icons/icon128.png)

# ⚡ LinkSpeed

**A lightweight, zero-dependency Chrome Extension for accurate internet speed testing via direct download links.**

[فارسی (Persian README)](README.md) · [Server Config](servers.json)

![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-38bdf8?style=flat-square)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-10b981?style=flat-square)
![Languages](https://img.shields.io/badge/UI-FA%20%7C%20EN-6366f1?style=flat-square)

</div>

---

## ✨ Features

- **Direct-Link Download Testing:** Measures real-world throughput using streaming `fetch()` (`ReadableStream`) with `AbortController` for clean, instant termination.
- **Detailed Live Metrics:** Displays real-time speed (**Mbps** & **MB/s**), **Average Speed**, **Peak Speed**, **Latency (TTFB)**, **Downloaded Volume**, **Elapsed Time**, and a live **Canvas Speed Graph**.
- **Bilingual UI (Persian & English):** Instant RTL/LTR switching between **فارسی** and **English**, persisted locally.
- **Configurable Limits:** Set custom **Max Test Duration** (seconds) and **Max Download Size** (MB) to control bandwidth consumption.
- **Remote GitHub Server Config (`servers.json`):** Fetch and update the server list directly from any GitHub Raw `servers.json` URL, with local caching and bundled offline fallback.
- **Custom URL Mode:** Test any arbitrary direct download link on the fly.
- **HTML Page Guard:** Automatically detects if a URL returns an HTML webpage instead of a binary download file.
- **Local Test History:** Keeps your recent 15 results locally to compare servers side-by-side.

---

## 📦 Installation (Developer Mode)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/linkspeed.git
   ```
2. Open Chrome (or Edge / Brave) and navigate to:
   ```text
   chrome://extensions
   ```
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the project folder.
5. Pin **LinkSpeed** to your browser toolbar and click to start testing.

---

## ⚙️ Remote `servers.json` Configuration

LinkSpeed can update its test server list remotely from GitHub without republishing the extension.

1. Host your `servers.json` file in a GitHub repository.
2. Copy the **Raw** URL (e.g., `https://raw.githubusercontent.com/YOUR_USERNAME/linkspeed/main/servers.json`).
3. Open the **Settings** tab in LinkSpeed, paste the URL, and click **Fetch & Update Servers**.

### `servers.json` Schema

```json
{
  "version": 2,
  "updated_at": "2026-12-08",
  "servers": [
    {
      "id": "cloudflare-anycast-100",
      "name": "Cloudflare (Global Anycast - 100 MB)",
      "name_fa": "کلودفلر (جهانی انی‌کست - ۱۰۰ مگابایت)",
      "region": "global",
      "url": "https://speed.cloudflare.com/__down?bytes=100000000",
      "file_size_mb": 100
    }
  ]
}
```

| Field | Required | Description |
| :--- | :---: | :--- |
| `id` | Yes | Unique server identifier |
| `name` | Yes | Display name in English (also fallback for Persian) |
| `name_fa` | No | Display name when Persian UI is active |
| `region` | No | Grouping tag (`"iran"`, `"global"`, or custom) |
| `url` | Yes | Direct binary download URL (must **not** be an HTML page) |
| `file_size_mb` | No | Approximate file size in MB |

---

## 🗂️ Project Structure

```text
linkspeed-extension/
├── manifest.json       # Chrome Extension Manifest V3 config
├── popup.html          # Main popup markup
├── popup.css           # Dark responsive RTL/LTR styling
├── popup.js            # Streaming speed engine, chart, settings & sync
├── i18n.js             # Persian & English localization dictionary
├── servers.json        # Bundled fallback server list
├── icons/              # Extension icons (16, 48, 128 px)
├── README.md           # English documentation
└── README.fa.md        # Persian documentation
```

---

## 🔒 Privacy & Permissions

- **`storage`:** Stores your preferences, cached server list, and local test history on your device only.
- **`host_permissions` (`<all_urls>`):** Required so the extension can stream test files from arbitrary download servers and fetch `servers.json` from GitHub without browser CORS restrictions.
- **Zero telemetry:** No analytics, tracking scripts, or external servers beyond the download link you explicitly test.

---

## 📄 License

MIT License — free to use, modify, and distribute.
