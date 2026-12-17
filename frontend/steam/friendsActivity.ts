import type { FriendActivityCategory } from "../types";
import { findFirstHostElement, getElementFiber, type ReactFiberNode } from "./fiberAnchor";

export const FRIEND_ACTIVITY_CATEGORIES: FriendActivityCategory[] = [
  "games_cards",
  "achievements",
  "media",
  "reviews_status",
  "all",
];

/**
 * Safe limits for Friends tab history loading.
 * Steam's own initial FetchLatestActivity already fetches up to 100 items (DW = 100) in the background
 * as soon as the game page opens. Forcing extra FetchActivityHistory calls downloads full HTTP previews
 * for every hidden historical official announcement (~5s+ bottleneck).
 * Therefore we render Steam's preloaded 100-item cache immediately (0ms) and only run 1 small
 * 20-item probe automatically if the initial cache contained zero friend items within the past 180 days.
 */
export const FRIENDS_FETCH_BATCH_SIZE = 20;
export const MAX_FRIENDS_EMPTY_PROBE_FETCHES = 1;
export const MAX_FRIENDS_PROBE_AGE_SECONDS = 180 * 86400;
/** Stop automatic scroll fetching once native timeline crosses older than 1 year. */
export const MAX_FRIENDS_AUTO_AGE_SECONDS = 365 * 86400;

export function isFriendHistoryPastAgeLimit(
  oldestActivityTime: number | null,
  nowSeconds: number,
  maxAgeSeconds = MAX_FRIENDS_AUTO_AGE_SECONDS
): boolean {
  return (
    oldestActivityTime !== null &&
    oldestActivityTime > 0 &&
    oldestActivityTime < nowSeconds - maxAgeSeconds
  );
}

export interface FriendsInitialLoadInput {
  hasMoreHistory: boolean;
  storeAvailable: boolean;
  cachedFriendCount: number;
  fetchesDone: number;
  consecutivePureOfficialFetches: number;
  oldestActivityTime: number | null;
  nowSeconds: number;
}

export type FriendsInitialLoadDecision =
  | { action: "fetch" }
  | { action: "done"; exhausted: boolean };

/**
 * Pure decision for Friends tab initial loading:
 * - If Steam has no more history, timeline is older than 1 year, or a probe returned 0 new friend items ->
 *   done with `exhausted: true` (disables further scroll fetches).
 * - If Steam's preloaded 100-item cache already has friend activity (`cachedFriendCount > 0`) ->
 *   done immediately with zero extra network calls (`0ms` open!).
 * - Only when `cachedFriendCount === 0` and timeline is still recent (< 180 days, e.g. buried under
 *   a burst of recent hotfixes), run at most 1 small 20-item probe.
 */
export function evaluateFriendsInitialLoad(
  input: FriendsInitialLoadInput
): FriendsInitialLoadDecision {
  if (!input.storeAvailable || !input.hasMoreHistory) {
    return { action: "done", exhausted: true };
  }

  if (
    isFriendHistoryPastAgeLimit(input.oldestActivityTime, input.nowSeconds) ||
    input.consecutivePureOfficialFetches >= 1
  ) {
    return { action: "done", exhausted: true };
  }

  if (input.cachedFriendCount > 0) {
    return { action: "done", exhausted: false };
  }

  if (
    isFriendHistoryPastAgeLimit(
      input.oldestActivityTime,
      input.nowSeconds,
      MAX_FRIENDS_PROBE_AGE_SECONDS
    )
  ) {
    return { action: "done", exhausted: true };
  }

  if (input.fetchesDone >= MAX_FRIENDS_EMPTY_PROBE_FETCHES) {
    return { action: "done", exhausted: true };
  }

  return { action: "fetch" };
}

/** Steam EF (EUserNewsType) numeric values observed in SteamUI AppActivity renderer. */
export const STEAM_USER_NEWS_TYPE = {
  AchievementUnlocked: 2,
  ReceivedNewGame: 3,
  AddedGameToWishlist: 9,
  RecommendedGame: 10,
  ScreenshotDeprecated: 11,
  VideoDeprecated: 12,
  Screenshot: 13,
  Video: 14,
  WorkshopItem: 15,
  UserStatus: 16,
  ScreenshotTagged: 21,
  PlayedGameFirstTime: 30,
  PostedAnnouncement: 1002,
} as const;

export type NativeActivityKind = "official" | Exclude<FriendActivityCategory, "all">;

export interface NativeActivityEventLike {
  eEventType?: unknown;
  bIsGameActivity?: unknown;
  unUniqueID?: unknown;
}

export interface FriendsFilterSummary {
  counts: Record<FriendActivityCategory, number>;
  visibleCount: number;
  hiddenOfficialCount: number;
  renderedDayCount: number;
  visibleDayCount: number;
  nDaysToDisplay: number | null;
  setDaysToDisplay: ((days: number) => void) | null;
}

export function createEmptyFriendsSummary(): FriendsFilterSummary {
  return {
    counts: createEmptyFriendCounts(),
    visibleCount: 0,
    hiddenOfficialCount: 0,
    renderedDayCount: 0,
    visibleDayCount: 0,
    nDaysToDisplay: null,
    setDaysToDisplay: null,
  };
}

interface SteamAppActivityDayLike {
  events?: NativeActivityEventLike[];
}

interface SteamAppActivityLike {
  appActivityByDay?: SteamAppActivityDayLike[];
  m_bNoMoreHistoryAvailable?: boolean;
  m_rtOldestActivityTime?: number;
  GetOldestActivityTime?: () => number;
}

interface SteamAppActivityStoreLike {
  GetAppActivity?: (appid: number) => SteamAppActivityLike | undefined;
  FetchLatestActivity?: (appid: number, force?: boolean) => Promise<unknown> | void;
  FetchActivityHistory?: (appid: number, count: number) => Promise<unknown> | void;
}

export interface NativeFriendsMeta {
  cachedDayCount: number;
  cachedFriendCount: number;
  cachedTotalCount: number;
  hasMoreHistory: boolean;
  oldestActivityTime: number | null;
  storeAvailable: boolean;
}

export const FRIENDS_HIDDEN_ATTR = "data-oac-friends-hidden";
export const FRIENDS_VISIBLE_ATTR = "data-oac-friends-visible";
export const FRIENDS_DAYS_LIST_ATTR = "data-oac-friends-days-list";
export const FRIENDS_CARDS_LIST_ATTR = "data-oac-friends-cards-list";

/**
 * Maps a Steam native UserNews / GameActivity event to either "official"
 * (filtered out of the Friends tab) or one of the 4 Friends activity buckets.
 */
export function classifyFriendEvent(
  event: NativeActivityEventLike | null | undefined
): NativeActivityKind | null {
  if (!event || typeof event !== "object") return null;

  const eventType = typeof event.eEventType === "number" ? event.eEventType : 0;
  if (eventType === STEAM_USER_NEWS_TYPE.PostedAnnouncement) {
    return "official";
  }

  if (event.bIsGameActivity === true) {
    return "games_cards";
  }

  switch (eventType) {
    case STEAM_USER_NEWS_TYPE.AchievementUnlocked:
      return "achievements";
    case STEAM_USER_NEWS_TYPE.Screenshot:
    case STEAM_USER_NEWS_TYPE.Video:
    case STEAM_USER_NEWS_TYPE.ScreenshotDeprecated:
    case STEAM_USER_NEWS_TYPE.VideoDeprecated:
    case STEAM_USER_NEWS_TYPE.ScreenshotTagged:
      return "media";
    case STEAM_USER_NEWS_TYPE.RecommendedGame:
    case STEAM_USER_NEWS_TYPE.UserStatus:
      return "reviews_status";
    default:
      return eventType > 0 ? "games_cards" : null;
  }
}

export function createEmptyFriendCounts(): Record<FriendActivityCategory, number> {
  return {
    all: 0,
    achievements: 0,
    media: 0,
    reviews_status: 0,
    games_cards: 0,
  };
}

function getAppActivityStore(ownerDoc?: Document): SteamAppActivityStoreLike | null {
  const candidates = [ownerDoc?.defaultView, window];
  for (const win of candidates) {
    if (!win) continue;
    try {
      const store = (win as unknown as { appActivityStore?: SteamAppActivityStoreLike })
        .appActivityStore;
      if (store && typeof store.GetAppActivity === "function") {
        return store;
      }
    } catch {
      // ignore cross-window access issues
    }
  }
  return null;
}

export function getNativeFriendsMeta(appid: number, ownerDoc?: Document): NativeFriendsMeta {
  const store = getAppActivityStore(ownerDoc);
  if (!store || typeof store.GetAppActivity !== "function") {
    return {
      cachedDayCount: 0,
      cachedFriendCount: 0,
      cachedTotalCount: 0,
      hasMoreHistory: false,
      oldestActivityTime: null,
      storeAvailable: false,
    };
  }

  try {
    const activity = store.GetAppActivity(appid);
    if (!activity) {
      return {
        cachedDayCount: 0,
        cachedFriendCount: 0,
        cachedTotalCount: 0,
        hasMoreHistory: true,
        oldestActivityTime: null,
        storeAvailable: true,
      };
    }
    const days = Array.isArray(activity.appActivityByDay) ? activity.appActivityByDay : [];
    const cachedDayCount = days.length;
    let cachedFriendCount = 0;
    let cachedTotalCount = 0;
    for (const day of days) {
      if (!day || !Array.isArray(day.events)) continue;
      for (const ev of day.events) {
        const kind = classifyFriendEvent(ev);
        if (kind !== null) {
          cachedTotalCount += 1;
          if (kind !== "official") {
            cachedFriendCount += 1;
          }
        }
      }
    }
    const hasMoreHistory = !activity.m_bNoMoreHistoryAvailable;
    const rawOldest =
      typeof activity.GetOldestActivityTime === "function"
        ? activity.GetOldestActivityTime()
        : activity.m_rtOldestActivityTime;
    const oldestActivityTime =
      typeof rawOldest === "number" && rawOldest > 0 && rawOldest < 0xffffffff
        ? rawOldest
        : null;
    return {
      cachedDayCount,
      cachedFriendCount,
      cachedTotalCount,
      hasMoreHistory,
      oldestActivityTime,
      storeAvailable: true,
    };
  } catch {
    return {
      cachedDayCount: 0,
      cachedFriendCount: 0,
      cachedTotalCount: 0,
      hasMoreHistory: false,
      oldestActivityTime: null,
      storeAvailable: false,
    };
  }
}

export async function refreshNativeFriendsActivity(
  appid: number,
  ownerDoc?: Document
): Promise<boolean> {
  const store = getAppActivityStore(ownerDoc);
  if (!store || typeof store.FetchLatestActivity !== "function") return false;
  try {
    await store.FetchLatestActivity(appid, true);
    return true;
  } catch {
    return false;
  }
}

export async function fetchOlderNativeFriendsActivity(
  appid: number,
  ownerDoc?: Document,
  count = FRIENDS_FETCH_BATCH_SIZE
): Promise<boolean> {
  const store = getAppActivityStore(ownerDoc);
  if (!store || typeof store.FetchActivityHistory !== "function") return false;
  try {
    await store.FetchActivityHistory(appid, count);
    return true;
  } catch {
    return false;
  }
}

function setElementAttrFlag(el: HTMLElement | null, attr: string, enabled: boolean): void {
  if (!el || !el.isConnected) return;
  if (enabled) {
    if (el.getAttribute(attr) !== "true") {
      el.setAttribute(attr, "true");
    }
  } else if (el.hasAttribute(attr)) {
    el.removeAttribute(attr);
  }
}

/**
 * Removes all Friends-tab visibility overrides from Steam's native activity container.
 */
export function clearFriendsActivityFilters(activityEl: HTMLElement | null): void {
  if (!activityEl || !activityEl.isConnected) return;
  const selector = `[${FRIENDS_HIDDEN_ATTR}], [${FRIENDS_VISIBLE_ATTR}], [${FRIENDS_DAYS_LIST_ATTR}], [${FRIENDS_CARDS_LIST_ATTR}]`;
  const nodes = activityEl.querySelectorAll(selector);
  for (const node of Array.from(nodes)) {
    node.removeAttribute(FRIENDS_HIDDEN_ATTR);
    node.removeAttribute(FRIENDS_VISIBLE_ATTR);
    node.removeAttribute(FRIENDS_DAYS_LIST_ATTR);
    node.removeAttribute(FRIENDS_CARDS_LIST_ATTR);
  }
}

/**
 * Walks Steam's native AppDetails `activity` React Fiber subtree (zero CSS-hash dependency):
 * - Hides the duplicate native "ACTIVITY" section header, "View Latest News" banner,
 *   and native "Load more activity" button (replaced by passive downward-scroll loading)
 * - Always hides official announcement cards (PostedAnnouncement = 1002)
 * - Filters friend activity cards by selected category
 * - Automatically hides day groups that have zero visible cards
 * - Returns live category counts and the native `setDaysToDisplay` controller
 */
export function applyFriendsActivityFilter(
  activityEl: HTMLElement | null,
  category: FriendActivityCategory
): FriendsFilterSummary {
  const emptySummary = createEmptyFriendsSummary();
  const counts = emptySummary.counts;

  if (!activityEl || !activityEl.isConnected) {
    return emptySummary;
  }

  const rootFiber = getElementFiber(activityEl);
  if (!rootFiber) {
    return emptySummary;
  }

  let nDaysToDisplay: number | null = null;
  let setDaysToDisplay: ((days: number) => void) | null = null;
  let hiddenOfficialCount = 0;

  const dayEls: HTMLElement[] = [];
  const dayVisibleCards = new Map<HTMLElement, number>();
  const cardAssignments: Array<{ el: HTMLElement; hidden: boolean }> = [];
  const chromeToHide = new Set<HTMLElement>();
  const seenCardEls = new Set<HTMLElement>();

  // Walk ONLY inside activityEl's child subtree (do not follow rootFiber.sibling).
  // Prune child subtrees of matched leaf components (cards, headers, banners, buttons)
  // so 100+ achievement cards never exhaust the traversal budget.
  const visited = new Set<ReactFiberNode>();
  const stack: ReactFiberNode[] = rootFiber.child ? [rootFiber.child] : [];
  let budget = 30000;

  while (stack.length > 0 && budget > 0) {
    const node = stack.pop()!;
    budget -= 1;

    if (visited.has(node)) continue;
    visited.add(node);

    let pruneChildren = false;
    const props = node.memoizedProps;
    if (props && typeof props === "object") {
      // 1. Native YG component exposing nDaysToDisplay / setDaysToDisplay.
      if (
        setDaysToDisplay === null &&
        typeof props.nDaysToDisplay === "number" &&
        typeof props.setDaysToDisplay === "function"
      ) {
        nDaysToDisplay = props.nDaysToDisplay;
        setDaysToDisplay = props.setDaysToDisplay as (days: number) => void;
      }

      // 2. Duplicate native "ACTIVITY" header bar (KU inside YU).
      if (
        typeof props.label === "string" &&
        props.showRule === true &&
        typeof props.id === "string" &&
        !("day" in props)
      ) {
        const headerEl = findFirstHostElement(node.child);
        if (headerEl && activityEl.contains(headerEl)) {
          chromeToHide.add(headerEl);
          pruneChildren = true;
        }
      }

      // 3. Native "View Latest News" shortcut bar (q4n).
      if (
        props.appActivity &&
        typeof props.appActivity === "object" &&
        "lastAddedPartnerEvent" in (props.appActivity as Record<string, unknown>)
      ) {
        const bannerEl = findFirstHostElement(node.child);
        if (bannerEl && activityEl.contains(bannerEl)) {
          chromeToHide.add(bannerEl);
          pruneChildren = true;
        }
      }

      // 3b. Native "Load more activity" button container (W4n) — always hidden in Friends tab.
      if (
        typeof props.bMaybeHistoryAvailable === "boolean" &&
        typeof props.bLimitedToDaysToDisplay === "boolean" &&
        props.bMaybeHistoryAvailable &&
        props.bLimitedToDaysToDisplay
      ) {
        const btnEl = findFirstHostElement(node.child);
        if (btnEl && activityEl.contains(btnEl)) {
          chromeToHide.add(btnEl);
          pruneChildren = true;
        }
      }

      // 4. Day section container (LG / b2n): <div role="region" aria-labelledby={labelId}>.
      if (
        props.day &&
        typeof props.day === "object" &&
        Array.isArray((props.day as { events?: unknown }).events) &&
        typeof props.labelId === "string"
      ) {
        const dayEl = findFirstHostElement(node.child);
        if (dayEl && activityEl.contains(dayEl) && !dayVisibleCards.has(dayEl)) {
          dayVisibleCards.set(dayEl, 0);
          dayEls.push(dayEl);
        }
      }

      // 5. Individual activity event card (w2n). Prune its children immediately so we
      // never waste traversal budget inside achievement icon grids or comment threads.
      if (
        props.event &&
        typeof props.event === "object" &&
        typeof (props.event as NativeActivityEventLike).eEventType === "number" &&
        "unUniqueID" in (props.event as Record<string, unknown>)
      ) {
        pruneChildren = true;
        const cardEl = findFirstHostElement(node.child);
        if (cardEl && activityEl.contains(cardEl) && !seenCardEls.has(cardEl)) {
          seenCardEls.add(cardEl);
          const kind = classifyFriendEvent(props.event as NativeActivityEventLike);
          if (kind === "official") {
            hiddenOfficialCount += 1;
            cardAssignments.push({ el: cardEl, hidden: true });
          } else if (kind !== null) {
            counts.all += 1;
            counts[kind] += 1;
            const visible = category === "all" || category === kind;
            cardAssignments.push({ el: cardEl, hidden: !visible });
          }
        }
      }
    }

    if (node.sibling) stack.push(node.sibling);
    if (!pruneChildren && node.child) stack.push(node.child);
  }

  // Mark K4n day-list parent & each day's card-list container so newly mounted Steam nodes
  // stay hidden before paint until explicitly opted in with FRIENDS_VISIBLE_ATTR (zero flicker).
  if (dayEls.length > 0 && dayEls[0].parentElement && activityEl.contains(dayEls[0].parentElement)) {
    setElementAttrFlag(dayEls[0].parentElement, FRIENDS_DAYS_LIST_ATTR, true);
  }

  // Apply chrome hiding (duplicate native header, "View Latest News" bar, and native "Load more" button).
  for (const el of chromeToHide) {
    setElementAttrFlag(el, FRIENDS_HIDDEN_ATTR, true);
  }

  // Apply card visibility (opt-in visible + explicit hidden fallback) and tally per day region.
  let visibleCount = 0;
  for (const { el, hidden } of cardAssignments) {
    if (el.parentElement && activityEl.contains(el.parentElement)) {
      setElementAttrFlag(el.parentElement, FRIENDS_CARDS_LIST_ATTR, true);
    }
    setElementAttrFlag(el, FRIENDS_VISIBLE_ATTR, !hidden);
    setElementAttrFlag(el, FRIENDS_HIDDEN_ATTR, hidden);
    if (!hidden) {
      visibleCount += 1;
      for (const dayEl of dayEls) {
        if (dayEl.contains(el)) {
          dayVisibleCards.set(dayEl, (dayVisibleCards.get(dayEl) ?? 0) + 1);
          break;
        }
      }
    }
  }

  // Show only day groups that have >= 1 visible card (preventing orphan date headers).
  let visibleDayCount = 0;
  for (const dayEl of dayEls) {
    const count = dayVisibleCards.get(dayEl) ?? 0;
    const visibleDay = count > 0;
    setElementAttrFlag(dayEl, FRIENDS_VISIBLE_ATTR, visibleDay);
    setElementAttrFlag(dayEl, FRIENDS_HIDDEN_ATTR, !visibleDay);
    if (visibleDay) {
      visibleDayCount += 1;
    }
  }

  return {
    counts,
    visibleCount,
    hiddenOfficialCount,
    renderedDayCount: dayEls.length,
    visibleDayCount,
    nDaysToDisplay,
    setDaysToDisplay,
  };
}
