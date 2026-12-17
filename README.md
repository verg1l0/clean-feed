# Clean Feed

English | [简体中文](README.zh-CN.md)

A **Steam Millennium (v3.4+)** plugin that separates the Steam Library game detail page's mixed activity stream into two focused views: a searchable **Official Activity** feed and a spoiler-aware **Friends** tab.

![Clean Feed search and category filtering inside Steam Library](docs/screenshots/search-en.webp)

## Overview

Steam's game detail page mixes developer announcements and patch notes together with friend achievements, screenshots, reviews, and status updates—without search, filtering, or spoiler separation. Clean Feed organizes them cleanly in place as a standalone Millennium plugin without occupying a theme slot.

## Features

- **Official Activity (default view)**
  - Multi-keyword search across titles and patch notes with highlighted context snippets.
  - 5 categories (`Major Updates`, `Regular Updates`, `News`, `Events`, `Sales & Streams`), including patch notes posted under News.
  - Relative date range (`Last 7/30 days`, `Last 3 months`, `Last year`) and per-year filtering, loading older announcements automatically as you browse or filter.
  - Hides Steam's Featured highlight banner above the feed by default (configurable in settings).
- **Friends Activity (optional tab)**
  - Removes duplicate official announcements from the Friends view while keeping Steam's native social features intact (status updates, likes, comments, and screenshot viewer).
  - 5 categories ordered by spoiler risk (`Games & Cards`, `Achievements`, `Screenshots & Videos`, `Reviews & Status`, `All`), defaulting to `Games & Cards` (customizable in settings) to avoid accidental spoilers from unflagged screenshots, reviews, or achievements.
  - Can be disabled completely in settings for an official-only feed.
- **In-Library Reading**
  - Opens Steam's native in-Library event overlay and preserves your scroll position and active filters when closed.
  - Optional built-in reader overlay for stepping through filtered results, plus direct links to Steam News Hub.
- **Localization**
  - Follows your Steam client language with automatic fallbacks (`zh-CN → zh-TW → en`, `zh-TW → zh-CN → en`, or `<language> → en`).
  - Optional Traditional ↔ Simplified Chinese script conversion (via `opencc-js`, preserving regional game terminology and BBCode) synced into Steam's native event overlay on Chinese locales.
  - Plugin interface available in 10 languages (`English`, `简体中文`, `繁體中文`, `Русский`, `日本語`, `한국어`, `Deutsch`, `Français`, `Español`, `Português (BR)`), with English fallback for other Steam languages. Community translation PRs are welcome—see [frontend/locales/en-US.ts](frontend/locales/en-US.ts).
- **Native Controls & Update-Resilient Structure**
  - Uses native Steam UI controls (`TextField`, `Dropdown`, `DialogButton`, `Field`, `Toggle`) and locates Library sections structurally rather than relying on hashed CSS class names.

![Clean Feed category and time range filtering inside Steam Library](docs/screenshots/events-en.webp)

![Clean Feed Friends tab filtering screenshots across dates with official announcements removed](docs/screenshots/friends-en.webp)

## Requirements

- Steam Desktop Client (verified on Windows)
- [Millennium](https://steambrew.app/) **v3.4.0+** (verified on v3.7.0)

## Installation

### Manual Install (Recommended)

1. Install [Millennium](https://steambrew.app/) **v3.4.0+**, then download the versioned `clean-feed.star` package from the [Latest Release](https://github.com/verg1l0/clean-feed/releases/latest) and place it in:
   ```text
   <Steam Directory>/millennium/plugins/clean-feed.star
   ```
2. Restart Steam and enable **Clean Feed** under **Steam → Millennium → Plugins**.

### Quick Install / Update Script (Optional, Windows PowerShell)

If you prefer an automated Windows setup, [scripts/install.ps1](scripts/install.ps1) downloads the latest release `.star`, enables `"clean-feed"` in `millennium/config/config.json`, and offers to launch the official `MillenniumInstaller-Windows.exe` if Millennium is not installed yet (review the script before running):

```powershell
irm https://raw.githubusercontent.com/verg1l0/clean-feed/main/scripts/install.ps1 | iex
```

Re-run the same command anytime to update to the latest release, or place `clean-feed.star` next to `install.ps1` to install offline.

### Uninstall

Delete `<Steam Directory>/millennium/plugins/clean-feed.star` and restart Steam, or run [scripts/uninstall.ps1](scripts/uninstall.ps1) in Windows PowerShell (leaves Millennium and your other plugins untouched, with an optional prompt to launch Millennium's official uninstaller):

```powershell
irm https://raw.githubusercontent.com/verg1l0/clean-feed/main/scripts/uninstall.ps1 | iex
```

## Development & Building from Source

Requires [Bun](https://bun.sh/) v1.0+.

```bash
# Install dependencies
bun install

# Typecheck & run unit tests
bun run typecheck
bun test

# Build a standalone .star package into ./dist (no local Steam install required)
bun run build:dist

# Build and deploy directly into your local Steam Millennium plugins folder
bun run build

# Watch mode for local development
bun run dev
```

## Project Structure

```text
├── millennium.toml                 # Millennium v3 Starlight plugin manifest
├── package.json                    # Build scripts and dependencies
├── tsconfig.json                   # TypeScript configuration
├── THIRD_PARTY_LICENSES.md         # Third-party license notices (opencc-js / opencc-data)
├── frontend/
│   ├── index.tsx                   # Plugin entry, window lifecycle, and settings registration
│   ├── types.ts                    # Shared data models and settings types
│   ├── i18n.ts                     # Steam language mapping, date formatting & locale lookup
│   ├── locales/                    # Modular UI translations (10 built-in languages; PRs welcome)
│   ├── settings.ts                 # Settings persistence and subscription store
│   ├── steam/
│   │   ├── context.ts              # Steam window discovery and native event overlay helpers
│   │   ├── fiberAnchor.ts          # React Fiber traversal and Library section locators
│   │   ├── eventsApi.ts            # Partner events API client, pagination, LRU cache & filtering
│   │   ├── autoLoadPolicy.ts       # Official feed pagination policy
│   │   ├── friendsActivity.ts      # Native Friends activity classification & DOM filtering
│   │   ├── useFriendsActivity.ts   # Friends tab state, filtering, and history loading hook
│   │   └── chineseConvert.ts       # Lazy OpenCC script conversion with BBCode protection
│   ├── components/
│   │   ├── OfficialFeed.tsx        # Official / Friends dual-tab feed view
│   │   ├── EventCard.tsx           # Official announcement card with search highlights
│   │   ├── EventDetailModal.tsx    # Built-in in-Library reader overlay
│   │   └── PluginSettings.tsx      # Millennium plugin settings panel
│   ├── styles/
│   │   └── feedStyles.ts           # Scoped styles injected into Steam Library windows
│   └── vendor/
│       └── opencc/                 # Vendored opencc-js@1.4.2 runtime & Chinese dictionaries (MIT / Apache-2.0)
├── scripts/
│   ├── install.ps1                 # Windows PowerShell installer / updater
│   └── uninstall.ps1               # Windows PowerShell uninstaller
└── tests/
    └── core.test.ts                # Unit tests for filtering, i18n, OpenCC, settings & policies
```

## License

[MIT](LICENSE). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled third-party notices (`opencc-js` / `opencc-data`).
