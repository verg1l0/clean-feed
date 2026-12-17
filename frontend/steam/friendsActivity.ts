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
 * Limits for Friends tab history loading.
 * Because `fetchOlderNativeFriendsActivity` skips HTTP preview fetches for hidden official
 * announcements (`PostedAnnouncement = 1002`), fetching 100-item batches over Steam's CM
 * connection completes in a few hundred milliseconds instead of 5+ seconds.
 * On first open we render Steam's preloaded cache immediately (0ms) and run up to 2 fast
 * 100-item batches to cover up to 1 year of history without forcing manual clicks; mega-active
 * games beyond ~300 items continue seamlessly via downward-scroll auto-load.
 */
export const FRIENDS_FETCH_BATCH_SIZE = 100;
export const FRIENDS_HISTORY_FETCH_TIMEOUT_MS = 15000;
export const MAX_FRIENDS_INITIAL_FETCHES = 2;
export const MAX_FRIENDS_PURE_OFFICIAL_FETCHES = 2;
/** Stop automatic fetching once native timeline crosses older than 1 year. */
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
 * Pure decision for Friends tab initial fast-fill loading:
 * - Stops with `exhausted: true` when Steam has no more history, timeline crosses 1 year,
 *   or 2 consecutive 100-item batches returned zero new friend events.
 * - Otherwise runs up to `MAX_FRIENDS_INITIAL_FETCHES` (2) fast 100-item batches on first open
 *   so sparse categories (like Games & Cards or Reviews) show up to a full year right away,
 *   then yields to passive downward-scroll loading (`exhausted: false`) for mega-active games.
 */
export function evaluateFriendsInitialLoad(
  input: FriendsInitialLoadInput
): FriendsInitialLoadDecision {
  if (!input.storeAvailable || !input.hasMoreHistory) {
    return { action: "done", exhausted: true };
  }

  if (
    isFriendHistoryPastAgeLimit(input.oldestActivityTime, input.nowSeconds) ||
    input.consecutivePureOfficialFetches >= MAX_FRIENDS_PURE_OFFICIAL_FETCHES
  ) {
    return { action: "done", exhausted: true };
  }

  if (input.fetchesDone >= MAX_FRIENDS_INITIAL_FETCHES) {
    return { action: "done", exhausted: false };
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
  filterMatched: boolean;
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
    filterMatched: false,
    nDaysToDisplay: null,
    setDaysToDisplay: null,
  };
}

export interface FriendsRevealInput {
  showingFriends: boolean;
  initialLoading: boolean;
  storeAvailable: boolean;
  cachedDayCount: number;
  filterMatched: boolean;
}

/**
 * Fail-closed gate for revealing Steam's native activity container in the Friends tab.
 * When our Fiber filter fails to match any day group or event card, only reveal the native
 * container if Steam's store is readable AND confirms zero activity days (`cachedDayCount === 0`).
 * Both `cachedDayCount > 0` and an unreadable store (`storeAvailable === false`) stay hidden so
 * unfiltered announcements or potential spoilers are never exposed.
 */
export function shouldRevealNativeFriendsFeed(input: FriendsRevealInput): boolean {
  if (!input.showingFriends || input.initialLoading) {
    return false;
  }
  if (!input.filterMatched && (!input.storeAvailable || input.cachedDayCount > 0)) {
    return false;
  }
  return true;
}

interface SteamActivityEventDetailLike extends NativeActivityEventLike {
  LoadDetails?: () => Promise<boolean> | boolean;
}

interface SteamAppActivityDayLike {
  events?: NativeActivityEventLike[];
  allEvents?: SteamActivityEventDetailLike[];
}

interface SteamAppActivityLike {
  appActivityByDay?: SteamAppActivityDayLike[];
  m_mapActivityByDay?: {
    forEach: (cb: (day: SteamAppActivityDayLike) => void) => void;
  };
  m_bNoMoreHistoryAvailable?: boolean;
  m_rtOldestActivityTime?: number;
  GetOldestActivityTime?: () => number;
  LoadDetails?: () => Promise<boolean>;
}

export interface SteamAppActivityStoreLike {
  GetAppActivity?: (appid: number) => SteamAppActivityLike | undefined;
  FetchLatestActivity?: (appid: number, force?: boolean) => Promise<unknown> | void;
  FetchActivityHistory?: (appid: number, count: number) => Promise<unknown> | void;
  m_mapAppActivity?: {
    get?: (appid: number) => SteamAppActivityLike | undefined;
    has?: (appid: number) => boolean;
  };
  m_setAppsLoading?: {
    has?: (appid: number) => boolean;
  };
  m_mapMergeQueue?: {
    get?: (appid: number) => Promise<unknown> | undefined;
  };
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

export function readNativeFriendsMetaFromStore(
  store: SteamAppActivityStoreLike | null | undefined,
  appid: number
): NativeFriendsMeta {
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
      // Activity object is not restored/loaded yet; do not treat unknown state as confirmed empty.
      return {
        cachedDayCount: 0,
        cachedFriendCount: 0,
        cachedTotalCount: 0,
        hasMoreHistory: true,
        oldestActivityTime: null,
        storeAvailable: false,
      };
    }
    if (!Array.isArray(activity.appActivityByDay)) {
      // Activity object exists but its day-list schema is unrecognized -> fail closed.
      return {
        cachedDayCount: 0,
        cachedFriendCount: 0,
        cachedTotalCount: 0,
        hasMoreHistory: false,
        oldestActivityTime: null,
        storeAvailable: false,
      };
    }
    const days = activity.appActivityByDay;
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

export function getNativeFriendsMeta(appid: number, ownerDoc?: Document): NativeFriendsMeta {
  return readNativeFriendsMetaFromStore(getAppActivityStore(ownerDoc), appid);
}

async function awaitWithDeadline(
  pending: Promise<unknown>,
  deadline: number
): Promise<"settled" | "rejected" | "timeout"> {
  const remainingMs = deadline - Date.now();
  if (remainingMs <= 0) {
    return "timeout";
  }

  let outcome: "settled" | "rejected" | "timeout" = "settled";
  let timerId: ReturnType<typeof globalThis.setTimeout> | null = null;
  try {
    await Promise.race([
      pending.then(
        () => {
          outcome = "settled";
        },
        () => {
          outcome = "rejected";
        }
      ),
      new Promise<void>((resolve) => {
        timerId = globalThis.setTimeout(() => {
          outcome = "timeout";
          resolve();
        }, remainingMs);
      }),
    ]);
  } finally {
    if (timerId !== null) {
      globalThis.clearTimeout(timerId);
    }
  }
  return outcome;
}

export interface WaitForActivityReadyOptions {
  triggerFetch?: boolean;
  isCancelled?: () => boolean;
  timeoutMs?: number;
  pollIntervalMs?: number;
}

/**
 * Waits for Steam's async `RequestRestoreActivity` / `RestoreActivity` disk restore and any
 * queued `m_mapMergeQueue` merge for `appid` to settle so `FetchActivityHistory` never runs
 * while `GetAppActivity(appid)` is still `undefined` (which Steam silently ignores as a no-op).
 */
export async function waitForStoreActivityReady(
  store: SteamAppActivityStoreLike | null | undefined,
  appid: number,
  options: WaitForActivityReadyOptions = {}
): Promise<boolean> {
  if (!store || typeof store.GetAppActivity !== "function") return false;

  const {
    triggerFetch = true,
    isCancelled,
    timeoutMs = 5000,
    pollIntervalMs = 35,
  } = options;

  const deadline = Date.now() + timeoutMs;

  if (triggerFetch) {
    try {
      store.GetAppActivity(appid);
      if (typeof store.FetchLatestActivity === "function") {
        const maybePromise = store.FetchLatestActivity(appid, false);
        if (maybePromise && typeof maybePromise.then === "function") {
          const outcome = await awaitWithDeadline(maybePromise, deadline);
          if (outcome === "timeout" || isCancelled?.()) return false;
        }
      }
    } catch {
      return false;
    }
  }

  const readActivity = (): SteamAppActivityLike | undefined => {
    try {
      if (store.m_mapAppActivity && typeof store.m_mapAppActivity.get === "function") {
        return store.m_mapAppActivity.get(appid);
      }
      return store.GetAppActivity?.(appid);
    } catch {
      return undefined;
    }
  };

  const isLoadingFromDisk = (): boolean => {
    try {
      return Boolean(store.m_setAppsLoading?.has?.(appid));
    } catch {
      return false;
    }
  };

  while (true) {
    if (isCancelled?.()) return false;
    const activity = readActivity();
    if (activity && !isLoadingFromDisk()) {
      break;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    const sleepMs = Math.min(pollIntervalMs, Math.max(1, deadline - Date.now()));
    await new Promise<void>((resolve) => globalThis.setTimeout(resolve, sleepMs));
  }

  if (isCancelled?.()) return false;

  // Drain any in-flight merge (e.g. LoadDetailsAndSave or FetchLatestActivityFromServer)
  // within the shared deadline so a stalled Steam merge ends this pass cleanly.
  for (let pass = 0; pass < 3; pass += 1) {
    if (isCancelled?.()) return false;
    const pendingMerge = store.m_mapMergeQueue?.get?.(appid);
    if (!pendingMerge || typeof pendingMerge.then !== "function") {
      break;
    }
    const activity = readActivity();
    const outcome = await runWithFastFriendsDetails(activity, () =>
      awaitWithDeadline(pendingMerge, deadline)
    );
    if (outcome === "timeout" || isCancelled?.()) {
      return false;
    }
    if (store.m_mapMergeQueue?.get?.(appid) === pendingMerge) {
      break;
    }
  }

  return Boolean(readActivity()) && !isCancelled?.();
}

export async function waitForNativeFriendsActivityReady(
  appid: number,
  ownerDoc?: Document,
  isCancelled?: () => boolean
): Promise<boolean> {
  const store = getAppActivityStore(ownerDoc);
  return waitForStoreActivityReady(store, appid, {
    triggerFetch: true,
    isCancelled,
  });
}

export async function refreshNativeFriendsActivity(
  appid: number,
  ownerDoc?: Document,
  isCancelled?: () => boolean
): Promise<boolean> {
  const store = getAppActivityStore(ownerDoc);
  if (!store || typeof store.FetchLatestActivity !== "function") return false;
  try {
    const deadline = Date.now() + 5000;
    const maybePromise = store.FetchLatestActivity(appid, true);
    if (maybePromise && typeof maybePromise.then === "function") {
      const outcome = await awaitWithDeadline(maybePromise, deadline);
      if (outcome === "timeout" || isCancelled?.()) return false;
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) return false;
    return await waitForStoreActivityReady(store, appid, {
      triggerFetch: false,
      isCancelled,
      timeoutMs: remainingMs,
    });
  } catch {
    return false;
  }
}

/**
 * Runs a Steam `FetchActivityHistory` call while temporarily scoping `activity.LoadDetails`
 * so hidden official announcements (`PostedAnnouncement = 1002`) skip their slow
 * `store.steampowered.com` HTTP preview fetches.
 *
 * Friend event details — including screenshot thumbnails (`Screenshot = 13` via batched CM
 * `GetDetails`) and all other friend event types — run completely untouched.
 * If Steam ever changes the internal `m_mapActivityByDay` / `LoadDetails` shape, this falls
 * back transparently to Steam's original `LoadDetails`.
 */
export async function runWithFastFriendsDetails<T>(
  activity: SteamAppActivityLike | null | undefined,
  task: () => Promise<T>
): Promise<T> {
  if (
    !activity ||
    typeof activity.LoadDetails !== "function" ||
    !activity.m_mapActivityByDay ||
    typeof activity.m_mapActivityByDay.forEach !== "function"
  ) {
    return task();
  }

  const originalLoadDetails = activity.LoadDetails;
  const hadOwnLoadDetails = Object.prototype.hasOwnProperty.call(activity, "LoadDetails");

  const fastLoadDetails = async function (this: SteamAppActivityLike): Promise<boolean> {
    const dayMap = this.m_mapActivityByDay;
    if (!dayMap || typeof dayMap.forEach !== "function") {
      return originalLoadDetails.call(this);
    }

    const pending: Array<Promise<boolean> | boolean> = [];
    dayMap.forEach((day) => {
      const list = Array.isArray(day?.allEvents)
        ? day.allEvents
        : Array.isArray(day?.events)
          ? (day.events as SteamActivityEventDetailLike[])
          : [];
      for (const ev of list) {
        if (!ev || typeof ev.LoadDetails !== "function") continue;
        if (ev.eEventType === STEAM_USER_NEWS_TYPE.PostedAnnouncement) continue;
        pending.push(ev.LoadDetails());
      }
    });

    if (pending.length === 0) return false;
    const results = await Promise.allSettled(pending);
    return results.some((r) => r.status === "fulfilled" && Boolean(r.value));
  };

  activity.LoadDetails = fastLoadDetails;
  try {
    return await task();
  } finally {
    if (activity.LoadDetails === fastLoadDetails) {
      if (hadOwnLoadDetails) {
        activity.LoadDetails = originalLoadDetails;
      } else {
        delete activity.LoadDetails;
      }
    }
  }
}

export async function fetchOlderStoreActivity(
  store: SteamAppActivityStoreLike | null | undefined,
  appid: number,
  count = FRIENDS_FETCH_BATCH_SIZE,
  timeoutMs = FRIENDS_HISTORY_FETCH_TIMEOUT_MS
): Promise<boolean> {
  if (!store || typeof store.FetchActivityHistory !== "function") return false;
  try {
    const activity =
      typeof store.GetAppActivity === "function" ? store.GetAppActivity(appid) : undefined;
    const deadline = Date.now() + timeoutMs;
    const outcome = await runWithFastFriendsDetails(activity, async () => {
      const maybePromise = store.FetchActivityHistory!(appid, count);
      if (maybePromise && typeof maybePromise.then === "function") {
        return awaitWithDeadline(maybePromise, deadline);
      }
      return "settled" as const;
    });
    return outcome === "settled";
  } catch {
    return false;
  }
}

export async function fetchOlderNativeFriendsActivity(
  appid: number,
  ownerDoc?: Document,
  count = FRIENDS_FETCH_BATCH_SIZE
): Promise<boolean> {
  return fetchOlderStoreActivity(getAppActivityStore(ownerDoc), appid, count);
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

export interface DaysDisplayController {
  nDaysToDisplay: number;
  setDaysToDisplay: (days: number) => void;
}

/**
 * Locates Steam's `YG` component props (`nDaysToDisplay` / `setDaysToDisplay`),
 * which wrap the native `activity` section container as an ancestor fiber (`YG -> YU -> activityEl`).
 */
export function findDaysDisplayControllerFromAncestors(
  rootFiber: ReactFiberNode | null,
  maxSteps = 16
): DaysDisplayController | null {
  let curr = rootFiber;
  let steps = 0;
  while (curr && steps < maxSteps) {
    const props = curr.memoizedProps;
    if (
      props &&
      typeof props === "object" &&
      typeof props.nDaysToDisplay === "number" &&
      typeof props.setDaysToDisplay === "function"
    ) {
      return {
        nDaysToDisplay: props.nDaysToDisplay,
        setDaysToDisplay: props.setDaysToDisplay as (days: number) => void,
      };
    }
    curr = curr.return ?? null;
    steps += 1;
  }
  return null;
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

  const ancestorController = findDaysDisplayControllerFromAncestors(rootFiber);
  let nDaysToDisplay: number | null = ancestorController?.nDaysToDisplay ?? null;
  let setDaysToDisplay: ((days: number) => void) | null =
    ancestorController?.setDaysToDisplay ?? null;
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
    filterMatched: dayEls.length > 0 || cardAssignments.length > 0,
    nDaysToDisplay,
    setDaysToDisplay,
  };
}
