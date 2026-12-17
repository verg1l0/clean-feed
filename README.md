# Clean Feed

English | [简体中文](README.zh-CN.md)

A **Steam Millennium (v3.4+)** plugin that replaces the Steam Library game detail page's mixed friend activity feed with a clean, searchable, filterable official-only updates feed.

![Clean Feed search and category filtering inside Steam Library](docs/screenshots/search-en.webp)

## Why Clean Feed?

Steam's game detail page mixes official announcements and patch notes with friend achievements, screenshots, and status posts—and provides no search or category/time filtering. Clean Feed replaces that feed directly in place, and because it runs as a Millennium plugin rather than a theme, it works alongside any Steam skin.

## Features

- **Clean official-only feed**: Hides Steam's mixed friend activity stream and renders official announcements in its place; also hides the large Featured highlight banner by default (configurable in plugin settings).
- **Search & multi-dimensional filtering**:
  - Instant multi-keyword search with full-width/half-width normalization and contextual highlight snippets around matches inside long patch notes.
  - 5 clear categories (`Major Updates`, `Regular Updates`, `News`, `Events`, `Sales & Streams`), automatically rescuing common patch notes and release notes misfiled under News.
  - Relative time range (`Last 7/30/90/365 days`) and per-year filters, backed by unified viewport-driven auto-loading with safe request limits.
- **Never leaves the Steam Library**:
  - Clicking any card opens Steam's native in-Library event overlay (`Esc` or `×` returns to your exact scroll position and filters), with scroll-anchor stabilization so slow-loading images in newer posts above do not push older posts off-screen.
  - Optional built-in in-Library reader overlay in plugin settings for stepping Previous/Next within your filtered results, plus one-click jump to Steam News Hub.
- **Multi-language support**:
  - Automatically follows your Steam client language across all Steam languages, with smart fallbacks (`zh-CN → zh-TW → en`, `zh-TW → zh-CN → en`, or `<your language> → en`).
  - For Chinese Steam locales, includes optional character-level Traditional ↔ Simplified Chinese conversion (`opencc-js`, preserving proper nouns and BBCode links/media) synced directly into Steam's native event overlay.
  - Plugin UI localized in English, Simplified Chinese, and Traditional Chinese.
- **Update-resilient**: Locates Steam Library sections structurally via React Fiber metadata instead of hardcoded obfuscated CSS class names.

![Clean Feed category and time range filtering inside Steam Library](docs/screenshots/events-en.webp)

## Requirements

- Steam Desktop Client
- [Millennium](https://steambrew.app/) **v3.4.0+** (verified on v3.7.0)

## Installation

1. Download `clean-feed.star` from the [Latest Release](https://github.com/verg1l0/clean-feed/releases/latest) and copy it into your Steam Millennium plugins folder:
   ```text
   <Steam Directory>/millennium/plugins/clean-feed.star
   ```
2. Restart Steam and enable **Clean Feed** under **Steam → Millennium → Plugins**.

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
│   ├── i18n.ts                     # en-US / zh-CN / zh-TW UI strings & Steam ELanguage map
│   ├── settings.ts                 # Settings persistence and subscription store
│   ├── steam/
│   │   ├── context.ts              # Steam window discovery, native modal opener & scroll stabilizer
│   │   ├── fiberAnchor.ts          # Shared React Fiber walker & activity section locator
│   │   ├── eventsApi.ts            # Partner events fetcher, pagination, LRU cache & filtering
│   │   ├── autoLoadPolicy.ts       # Unified viewport & budget state machine for auto-loading
│   │   └── chineseConvert.ts       # Lazy OpenCC character-level converter with BBCode protection
│   ├── components/
│   │   ├── OfficialFeed.tsx        # Inline feed UI & unified viewport-driven auto-loading
│   │   ├── EventCard.tsx           # Event card with contextual highlight snippets
│   │   ├── EventDetailModal.tsx    # Optional in-Library reader modal
│   │   └── PluginSettings.tsx      # Millennium plugin settings panel
│   ├── styles/
│   │   └── feedStyles.ts           # Scoped CSS injected into Steam Library windows
│   └── types/
│       └── opencc.d.ts             # Type declarations for opencc-js subpath imports
└── tests/
    └── core.test.ts                # Unit tests for classification, i18n, OpenCC, cache & auto-load
```

## License

[MIT](LICENSE). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for bundled third-party notices (`opencc-js` / `opencc-data`).
