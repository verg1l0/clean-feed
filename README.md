# Clean Feed

English | [简体中文](README.zh-CN.md)

A **Steam Millennium (v3.4+)** desktop plugin that replaces the Steam Library game detail page's mixed activity feed (friend screenshots, achievements, and status posts) **in place** with a clean, searchable, filterable official-only updates feed.

## Why It Exists

Steam's game detail page mixes developer announcements and patch notes with friend achievements, screenshots, and status updates, and offers no search or category/time filtering. Clean Feed replaces that feed directly in the left column—without touching the top tab bar and without occupying a Millennium theme slot—so it works alongside any Steam skin.

## Features

- **In-place official-only feed**: Hides Steam's mixed friend activity stream and renders official announcements in the same slot; hides the large Featured highlight banner by default (configurable in plugin settings).
- **Search & multi-dimensional filtering**:
  - Instant multi-keyword search with full-width/half-width normalization and contextual highlight snippets around matches inside long patch notes.
  - 5 categories (`Major Updates`, `Regular Updates`, `News`, `Events`, `Sales & Streams`), with silent correction for patch notes misfiled under News using Steam's `patchnotes` tag, linked `build_id`, and conservative title signals (`Patch Notes`, `Release Notes`, `Title Update`, `Hotfix`, etc.).
  - Time range filter (`Last 7/30/90/365 days` and per-year) with infinite scroll and bounded auto-backfill when switching categories, selecting older ranges, or searching.
- **Stays inside the Steam Library**:
  - Clicking an item opens Steam's native in-Library event overlay (`Esc` or `×` returns to your exact scroll position and filters), with scroll-anchor stabilization so slow-loading images in newer posts above do not shove older posts off-screen.
  - Optional built-in in-Library reader overlay in plugin settings for stepping Prev/Next within your filtered list, plus one-click jump to Steam News Hub.
- **Native multi-language support**:
  - Follows your Steam client language across all Steam languages (`lang_list` fallback: `zh-CN → zh-TW → en`, `zh-TW → zh-CN → en`, or `<lang> → en`).
  - Optional pure character-level Traditional ↔ Simplified Chinese conversion (`opencc-js`, preserving proper nouns and BBCode media/URLs) synced into Steam's native event overlay.
  - Plugin UI localized in Simplified Chinese, Traditional Chinese, and English (default for non-Chinese Steam locales).
- **Resilient against Steam CSS hash updates**: Locates Steam's `activity` and `activityrollup` sections via React Fiber metadata instead of hardcoded obfuscated CSS class names.

## Requirements

- Steam Desktop Client
- [Millennium](https://steambrew.app/) **v3.4.0+** (verified on v3.7.0)

## Installation

1. Copy `clean-feed.star` into your Steam Millennium plugins folder:
   ```text
   <Steam Directory>/millennium/plugins/clean-feed.star
   ```
2. Restart Steam and enable **Clean Feed** under **Steam → Millennium → Plugins**.
3. If you previously installed a legacy theme with a similar name, switch **Millennium → Themes** back to default or another skin so old scripts do not conflict.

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

# Build and auto-deploy directly into your local Steam Millennium plugins folder
bun run build

# Watch mode for local development
bun run dev
```

## Project Structure

```text
├── millennium.toml                 # Millennium v3 Starlight plugin manifest
├── package.json                    # Scripts and dependencies
├── tsconfig.json                   # Strict TypeScript config
├── THIRD_PARTY_LICENSES.md         # Third-party license notices (opencc-js / opencc-data)
├── frontend/
│   ├── index.tsx                   # Plugin entry, window lifecycle, and settings registration
│   ├── types.ts                    # Shared models and settings types
│   ├── i18n.ts                     # zh-CN / zh-TW / en-US UI strings & Steam ELanguage map
│   ├── settings.ts                 # Settings persistence and subscription store
│   ├── steam/
│   │   ├── context.ts              # Steam window discovery, native modal opener & scroll stabilizer
│   │   ├── fiberAnchor.ts          # Shared React Fiber walker & activity section locator
│   │   ├── eventsApi.ts            # Partner events fetcher, pagination, LRU cache & filtering
│   │   ├── autoLoadPolicy.ts       # Unified viewport & budget state machine for auto-loading
│   │   └── chineseConvert.ts       # Lazy OpenCC character-level converter with BBCode protection
│   ├── components/
│   │   ├── OfficialFeed.tsx        # Inline feed UI, infinite scroll & bounded auto-backfill
│   │   ├── EventCard.tsx           # Event card with contextual highlight snippets
│   │   ├── EventDetailModal.tsx    # Optional in-Library reader modal
│   │   └── PluginSettings.tsx      # Millennium plugin settings panel
│   ├── styles/
│   │   └── feedStyles.ts           # Scoped CSS injected into Steam Library windows
│   └── types/
│       └── opencc.d.ts             # Type declarations for opencc-js subpath imports
└── tests/
    └── core.test.ts                # Focused unit tests for classification, i18n, OpenCC & cache
```

## License

[MIT](LICENSE). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled third-party notices (`opencc-js` / `opencc-data`).
