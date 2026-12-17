import {
  DEFAULT_FILTER_STATE,
  type AppFeedCache,
  type EventCategory,
  type FeedFilterState,
  type OfficialEvent,
  type TimeRangeFilter,
} from "../types";
import {
  buildSteamLangListParam,
  getELanguageFallbackChain,
  resolveELanguage,
} from "../i18n";
import { getSettings } from "../settings";
import {
  convertChinesePlainText,
  convertSteamBbcodeChinese,
  resolveChineseConvertDirection,
} from "./chineseConvert";
import { getSteamLanguage } from "./context";

const PAGE_SIZE = 60;
const MAX_CACHED_APPS = 20;
const CLAN_IMAGE_CDN = "https://clan.fastly.steamstatic.com/images";

// 5 clear top-level categories aligned with user mental models:
// 1. major  - Major releases, regular milestones, DLC, beta releases, seasons
// 2. update - Small updates, patch notes, in-game content updates (+ silently corrected patches)
// 3. news   - News, dev blogs, upcoming announcements, Steam Awards
// 4. event  - In-game events, challenges, bonus XP, community/IRL events
// 5. promo  - Sales, discounts, free trials, cross-promotions, livestreams
const MAJOR_UPDATE_TYPES = new Set([10, 13, 14, 15, 29, 32, 33]);
const REGULAR_UPDATE_TYPES = new Set([12, 30]);
const GAME_EVENT_TYPES = new Set([2, 3, 4, 5, 6, 7, 22, 23, 24, 25, 26, 27, 35]);
const PROMO_STREAM_TYPES = new Set([8, 11, 17, 18, 19, 20, 21, 31, 34]);

// Conservative title signals to catch misclassified patch notes posted as "News" (28) or "Other" (1).
const PATCH_TITLE_REGEX =
  /\b(?:patch\s*notes?|release\s*notes?|title\s*update(?:\s*v?\d+(?:\.\d+)*)?|hotfix(?:\s*#?\d+)?|change\s*log|bug\s*fix(?:es)?|patch\s*v?\d+(?:\.\d+)*|update\s*v?\d+\.\d+(?:\.\d+)*|build\s*#?\d+|v\d+\.\d+(?:\.\d+)*(?:\s*[-–—:]|\s+(?:patch|update|hotfix|fix|notes?)))\b|(?:补丁说明|補丁說明|更新日志|更新日誌|更新说明|更新說明|更新註記|发行说明|發行說明|版本说明|版本說明|热修复|熱修復|热更新|熱更新|修复补丁|修復補丁|修复更新|修復更新|版本更新说明|补丁\s*v?\d|更新\s*v?\d+\.\d+)/i;

interface RawSteamEvent {
  gid?: string;
  event_gid?: string;
  appid?: number;
  clan_steamid?: string;
  clan_accountid?: number | string;
  clanid?: number | string;
  event_name?: string;
  event_type?: number;
  build_id?: number | string;
  build_branch?: string;
  rtime32_start_time?: number;
  jsondata?: string | Record<string, unknown>;
  feedlabel?: string;
  feedname?: string;
  announcement_body?: {
    gid?: string;
    event_gid?: string;
    clanid?: number | string;
    clan_steamid?: string;
    headline?: string;
    body?: string;
    posttime?: number;
    language?: number;
    tags?: string[];
  };
}

const feedCache = new Map<number, AppFeedCache>();
const inFlightRequests = new Map<string, Promise<AppFeedCache>>();

export function clearAllFeedCache(): void {
  feedCache.clear();
  inFlightRequests.clear();
}

function pruneFeedCache(protectedAppId: number): void {
  if (feedCache.size <= MAX_CACHED_APPS) return;
  for (const [appid, entry] of feedCache) {
    if (feedCache.size <= MAX_CACHED_APPS) break;
    if (appid === protectedAppId || entry.loading || entry.loadingMore) continue;
    feedCache.delete(appid);
  }
}

export function getOrCreateAppCache(appid: number): AppFeedCache {
  let cache = feedCache.get(appid);
  if (cache) {
    // Refresh LRU order.
    feedCache.delete(appid);
    feedCache.set(appid, cache);
    return cache;
  }

  cache = {
    appid,
    items: [],
    seenGids: new Set(),
    hasMore: true,
    loading: false,
    loadingMore: false,
    error: null,
    fetchedAt: 0,
    filter: { ...DEFAULT_FILTER_STATE },
  };
  feedCache.set(appid, cache);
  pruneFeedCache(appid);
  return cache;
}

export function updateAppFilter(appid: number, patch: Partial<FeedFilterState>): FeedFilterState {
  const cache = getOrCreateAppCache(appid);
  cache.filter = { ...cache.filter, ...patch };
  return cache.filter;
}

export function normalizeForSearch(text: string): string {
  try {
    return text.normalize("NFKC").toLowerCase();
  } catch {
    return text.toLowerCase();
  }
}

export function splitSearchTerms(rawQuery: string): string[] {
  return normalizeForSearch(rawQuery)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function classifyEvent(
  eventType: number,
  tags: string[],
  buildId: string,
  title: string
): Exclude<EventCategory, "all"> {
  if (MAJOR_UPDATE_TYPES.has(eventType)) return "major";
  if (REGULAR_UPDATE_TYPES.has(eventType)) return "update";
  if (PROMO_STREAM_TYPES.has(eventType)) return "promo";
  if (GAME_EVENT_TYPES.has(eventType)) return "event";

  // Ambiguous types (e.g., 28 News, 1 Other, 0 unknown):
  // Layer 1: Steam's own hard metadata signals (patchnotes tag or linked Steam build_id).
  const isAmbiguous = eventType === 28 || eventType === 1 || eventType === 0;
  if (isAmbiguous) {
    if (tags.includes("patchnotes") || (buildId !== "" && buildId !== "0")) {
      return "update";
    }
    // Layer 2: Conservative title signal for patch/hotfix notes posted under News/Other.
    if (PATCH_TITLE_REGEX.test(normalizeForSearch(title))) {
      return "update";
    }
  }

  return "news";
}

function parseJsonData(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === "object") return value as Record<string, unknown>;
  try {
    return JSON.parse(String(value)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function pickLocalizedString(value: unknown, langChain: number[]): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const langId of langChain) {
      const candidate = value[langId];
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) return entry.trim();
    }
  }
  return "";
}

function resolveClanImage(clanAccountId: string, filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("{STEAM_CLAN_IMAGE}") || trimmed.startsWith("{STEAM_CLAN_LOC_IMAGE}")) {
    return trimmed
      .replace(/^\{STEAM_CLAN_IMAGE\}/, CLAN_IMAGE_CDN)
      .replace(/^\{STEAM_CLAN_LOC_IMAGE\}/, CLAN_IMAGE_CDN);
  }
  if (!clanAccountId) return "";
  return `${CLAN_IMAGE_CDN}/${encodeURIComponent(clanAccountId)}/${encodeURIComponent(trimmed)}`;
}

export function resolveBodyMediaUrls(rawBody: string): string {
  return rawBody
    .replace(/\{STEAM_CLAN_IMAGE\}/g, CLAN_IMAGE_CDN)
    .replace(/\{STEAM_CLAN_LOC_IMAGE\}/g, CLAN_IMAGE_CDN);
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function stripSteamMarkup(raw: string): string {
  return decodeHtmlEntities(resolveBodyMediaUrls(raw))
    .replace(/\[img\][\s\S]*?\[\/img\]/gi, " ")
    .replace(/\[previewyoutube=[^\]]+\]\[\/previewyoutube\]/gi, " ")
    .replace(/\[url=[^\]]+\]([\s\S]*?)\[\/url\]/gi, "$1")
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractImageUrl(
  raw: RawSteamEvent,
  clanAccountId: string,
  bodyRaw: string,
  langChain: number[]
): string {
  const json = parseJsonData(raw.jsondata);
  const candidates = [
    pickLocalizedString(json.localized_capsule_image, langChain),
    pickLocalizedString(json.localized_title_image, langChain),
  ];

  for (const candidate of candidates) {
    const resolved = resolveClanImage(clanAccountId, candidate);
    if (resolved) return resolved;
  }

  const resolvedBody = resolveBodyMediaUrls(bodyRaw);
  const bbImg = resolvedBody.match(/\[img\](https?:\/\/[^\[]+)\[\/img\]/i);
  if (bbImg?.[1]) return bbImg[1].trim();

  const htmlImg = resolvedBody.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (htmlImg?.[1]) return htmlImg[1].trim();

  return "";
}

function normalizeRawEvent(
  raw: RawSteamEvent,
  fallbackAppId: number,
  langChain: number[],
  primaryELang: number
): OfficialEvent | null {
  const gid = String(raw.gid || raw.event_gid || raw.announcement_body?.event_gid || "").trim();
  if (!/^\d{6,25}$/.test(gid)) return null;

  const announcementGid = String(raw.announcement_body?.gid || "").trim();
  const clanSteamId = String(raw.clan_steamid || raw.announcement_body?.clan_steamid || "").trim();
  const clanAccountId = String(
    raw.announcement_body?.clanid || raw.clan_accountid || raw.clanid || ""
  ).trim();

  const tags = Array.isArray(raw.announcement_body?.tags)
    ? raw.announcement_body!.tags.filter((t): t is string => typeof t === "string")
    : [];
  const buildId = raw.build_id != null ? String(raw.build_id).trim() : "";
  const bodyLanguage =
    typeof raw.announcement_body?.language === "number"
      ? raw.announcement_body.language
      : -1;
  const originalEventName = String(raw.event_name || "").trim();

  const json = parseJsonData(raw.jsondata);
  let bodyRaw = String(
    raw.announcement_body?.body ||
      pickLocalizedString(json.localized_summary, langChain) ||
      ""
  );
  // Steam returns the localized headline in announcement_body.headline; event_name is often the unlocalized fallback.
  let title = String(
    raw.announcement_body?.headline || originalEventName || "Untitled"
  ).trim();

  const crossChineseDir = resolveChineseConvertDirection(primaryELang, bodyLanguage);
  const convertDir = getSettings().autoConvertChinese ? crossChineseDir : null;

  if (convertDir) {
    title = convertChinesePlainText(title, convertDir);
    bodyRaw = convertSteamBbcodeChinese(bodyRaw, convertDir);
  }

  const postTime = Number(
    raw.announcement_body?.posttime || raw.rtime32_start_time || 0
  );
  const eventType = Number(raw.event_type || 0);
  const appid = Number(raw.appid || fallbackAppId);
  const plainBody = stripSteamMarkup(bodyRaw);
  const snippet = plainBody.slice(0, 260);
  // Index localized title, fallback event_name (when distinct), and plain body.
  const searchParts = [title];
  if (originalEventName && originalEventName !== title) {
    searchParts.push(originalEventName);
  }
  searchParts.push(plainBody);
  const searchText = normalizeForSearch(searchParts.join("\n"));
  const imageUrl = extractImageUrl(raw, clanAccountId, bodyRaw, langChain);

  // Check both localized headline and original event_name for patch classification so localized titles also match.
  const classificationTitle =
    originalEventName && originalEventName !== title
      ? `${title} ${originalEventName}`
      : title;

  return {
    gid,
    announcementGid,
    clanSteamId,
    clanAccountId,
    appid,
    eventType,
    category: classifyEvent(eventType, tags, buildId, classificationTitle),
    tags,
    buildId,
    bodyLanguage,
    originalEventName,
    title,
    postTime,
    bodyRaw,
    plainBody,
    snippet,
    searchText,
    imageUrl,
    feedLabel: String(raw.feedlabel || raw.feedname || "").trim(),
    // Retain rawData only when cross-Chinese pre-seeding into partnerEventStore is needed.
    rawData: crossChineseDir ? raw : undefined,
  };
}

/**
 * Builds a context-aware snippet centered around the first search match when
 * a keyword matched deeper inside the article body.
 */
export function buildContextualSnippet(event: OfficialEvent, rawQuery: string): string {
  const terms = splitSearchTerms(rawQuery);
  if (terms.length === 0 || !event.plainBody) {
    return event.snippet;
  }

  const normalizedBody = normalizeForSearch(event.plainBody);
  let firstMatchIndex = -1;
  for (const term of terms) {
    const idx = normalizedBody.indexOf(term);
    if (idx !== -1 && (firstMatchIndex === -1 || idx < firstMatchIndex)) {
      firstMatchIndex = idx;
    }
  }

  if (firstMatchIndex === -1 || firstMatchIndex < 90) {
    return event.snippet;
  }

  const start = Math.max(0, firstMatchIndex - 48);
  const end = Math.min(event.plainBody.length, start + 220);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < event.plainBody.length ? "…" : "";
  return `${prefix}${event.plainBody.slice(start, end).trim()}${suffix}`;
}

async function requestAdjacentEvents(
  appid: number,
  cursor?: { gid: string; clanAccountId: string }
): Promise<OfficialEvent[]> {
  const steamLanguage = getSteamLanguage();
  const langChain = getELanguageFallbackChain(steamLanguage);
  const primaryELang = resolveELanguage(steamLanguage);
  const url = new URL("https://store.steampowered.com/events/ajaxgetadjacentpartnerevents/");
  url.searchParams.set("appid", String(appid));
  url.searchParams.set("count_before", "0");
  url.searchParams.set("count_after", String(PAGE_SIZE));
  url.searchParams.set("lang_list", buildSteamLangListParam(steamLanguage));
  url.searchParams.set("origin", window.location.origin);

  if (cursor?.gid) {
    url.searchParams.set("gidevent", cursor.gid);
  }
  if (cursor?.clanAccountId) {
    url.searchParams.set("clan_accountid", cursor.clanAccountId);
  }

  const response = await fetch(url.toString(), {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { events?: RawSteamEvent[] };
  const rawEvents = Array.isArray(payload?.events) ? payload.events : [];

  const parsed: OfficialEvent[] = [];
  for (const raw of rawEvents) {
    const normalized = normalizeRawEvent(raw, appid, langChain, primaryELang);
    if (normalized) parsed.push(normalized);
  }

  return parsed;
}

export async function loadInitialEvents(appid: number, forceRefresh = false): Promise<AppFeedCache> {
  const key = `init:${appid}`;
  const existing = inFlightRequests.get(key);
  if (existing && !forceRefresh) return existing;

  const cache = getOrCreateAppCache(appid);
  if (cache.loading) return existing ?? cache;
  if (!forceRefresh && cache.items.length > 0 && cache.fetchedAt > 0) {
    return cache;
  }

  const run = (async () => {
    cache.loading = true;
    cache.error = null;

    if (forceRefresh) {
      cache.items = [];
      cache.seenGids.clear();
      cache.hasMore = true;
    }

    try {
      const fetched = await requestAdjacentEvents(appid);
      let added = 0;
      for (const item of fetched) {
        if (cache.seenGids.has(item.gid)) continue;
        cache.seenGids.add(item.gid);
        cache.items.push(item);
        added += 1;
      }

      cache.items.sort((a, b) => b.postTime - a.postTime);
      cache.hasMore = fetched.length >= PAGE_SIZE && added > 0;
      cache.fetchedAt = Date.now();
    } catch (error) {
      cache.error = error instanceof Error ? error.message : String(error);
    } finally {
      cache.loading = false;
      inFlightRequests.delete(key);
    }

    return cache;
  })();

  inFlightRequests.set(key, run);
  return run;
}

export async function loadOlderEvents(appid: number): Promise<AppFeedCache> {
  const key = `older:${appid}`;
  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const cache = getOrCreateAppCache(appid);
  if (cache.loading || cache.loadingMore || !cache.hasMore) return cache;

  const oldest = cache.items[cache.items.length - 1];
  if (!oldest) {
    return loadInitialEvents(appid, true);
  }

  const run = (async () => {
    cache.loadingMore = true;
    cache.error = null;

    try {
      const fetched = await requestAdjacentEvents(appid, {
        gid: oldest.gid,
        clanAccountId: oldest.clanAccountId,
      });

      let added = 0;
      for (const item of fetched) {
        if (cache.seenGids.has(item.gid)) continue;
        cache.seenGids.add(item.gid);
        cache.items.push(item);
        added += 1;
      }

      cache.items.sort((a, b) => b.postTime - a.postTime);
      cache.hasMore = added > 0 && fetched.length >= Math.min(PAGE_SIZE, 2);
    } catch (error) {
      cache.error = error instanceof Error ? error.message : String(error);
    } finally {
      cache.loadingMore = false;
      inFlightRequests.delete(key);
    }

    return cache;
  })();

  inFlightRequests.set(key, run);
  return run;
}

export function getAvailableYears(items: OfficialEvent[]): number[] {
  const years = new Set<number>();
  for (const item of items) {
    if (!item.postTime) continue;
    const year = new Date(item.postTime * 1000).getFullYear();
    if (year >= 2003 && year <= 2100) years.add(year);
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Returns the earliest Unix timestamp (seconds) that should be covered for a
 * given time range filter, or null when no automatic backfill is required.
 */
export function getTargetCutoffSeconds(range: TimeRangeFilter, nowMs = Date.now()): number | null {
  if (range === "all") return null;

  if (range.startsWith("year:")) {
    const targetYear = Number(range.slice(5));
    if (!Number.isInteger(targetYear)) return null;
    return Math.floor(new Date(targetYear, 0, 1).getTime() / 1000);
  }

  const daysMap: Record<string, number> = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
    "365d": 365,
  };
  const days = daysMap[range];
  if (!days) return null;

  return Math.floor(nowMs / 1000) - days * 86400;
}

export function matchesTimeRange(postTime: number, range: TimeRangeFilter, nowMs = Date.now()): boolean {
  if (range === "all") return true;
  if (!postTime) return false;

  if (range.startsWith("year:")) {
    const targetYear = Number(range.slice(5));
    return new Date(postTime * 1000).getFullYear() === targetYear;
  }

  const cutoff = getTargetCutoffSeconds(range, nowMs);
  return cutoff === null ? true : postTime >= cutoff;
}

export function matchesSearchQuery(item: OfficialEvent, rawQuery: string): boolean {
  const terms = splitSearchTerms(rawQuery);
  if (terms.length === 0) return true;
  return terms.every((term) => item.searchText.includes(term));
}

export function filterEvents(items: OfficialEvent[], filter: FeedFilterState): OfficialEvent[] {
  const nowMs = Date.now();
  return items.filter((item) => {
    if (filter.category !== "all" && item.category !== filter.category) {
      return false;
    }
    if (!matchesTimeRange(item.postTime, filter.timeRange, nowMs)) {
      return false;
    }
    if (!matchesSearchQuery(item, filter.query)) {
      return false;
    }
    return true;
  });
}

export function countByCategory(
  items: OfficialEvent[],
  filter: Pick<FeedFilterState, "query" | "timeRange">
): Record<EventCategory, number> {
  const nowMs = Date.now();
  const counts: Record<EventCategory, number> = {
    all: 0,
    major: 0,
    update: 0,
    news: 0,
    event: 0,
    promo: 0,
  };

  for (const item of items) {
    if (!matchesTimeRange(item.postTime, filter.timeRange, nowMs)) continue;
    if (!matchesSearchQuery(item, filter.query)) continue;
    counts.all += 1;
    counts[item.category] += 1;
  }

  return counts;
}
