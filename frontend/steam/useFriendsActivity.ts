import { useCallback, useEffect, useRef, useState } from "react";
import type { FriendActivityCategory } from "../types";
import {
  applyFriendsActivityFilter,
  clearFriendsActivityFilters,
  createEmptyFriendsSummary,
  evaluateFriendsInitialLoad,
  fetchOlderNativeFriendsActivity,
  FRIENDS_FETCH_BATCH_SIZE,
  getNativeFriendsMeta,
  isFriendHistoryPastAgeLimit,
  MAX_FRIENDS_PURE_OFFICIAL_FETCHES,
  refreshNativeFriendsActivity,
  shouldRevealNativeFriendsFeed,
  waitForNativeFriendsActivityReady,
  type FriendsFilterSummary,
  type NativeFriendsMeta,
} from "./friendsActivity";

const SCROLL_BUFFER_PX = 320;
const MAX_SCROLL_BURST = 2;
const MAX_EMPTY_SEARCH_BATCHES = 3;

function didHistoryStall(before: NativeFriendsMeta, after: NativeFriendsMeta): boolean {
  const oldestMoved =
    after.oldestActivityTime !== null &&
    (before.oldestActivityTime === null || after.oldestActivityTime < before.oldestActivityTime);
  return (
    !oldestMoved &&
    after.cachedFriendCount <= before.cachedFriendCount &&
    after.cachedDayCount <= before.cachedDayCount
  );
}

function areFriendsSummariesEqual(a: FriendsFilterSummary, b: FriendsFilterSummary): boolean {
  return (
    a.visibleCount === b.visibleCount &&
    a.hiddenOfficialCount === b.hiddenOfficialCount &&
    a.renderedDayCount === b.renderedDayCount &&
    a.visibleDayCount === b.visibleDayCount &&
    a.filterMatched === b.filterMatched &&
    a.counts.all === b.counts.all &&
    a.counts.achievements === b.counts.achievements &&
    a.counts.media === b.counts.media &&
    a.counts.reviews_status === b.counts.reviews_status &&
    a.counts.games_cards === b.counts.games_cards
  );
}

function waitForNextFrame(doc: Document): Promise<void> {
  const win = doc.defaultView ?? window;
  return new Promise((resolve) => {
    win.requestAnimationFrame(() => resolve());
  });
}

export interface UseFriendsActivityOptions {
  appid: number;
  ownerDoc: Document;
  nativeActivityEl: HTMLElement | null;
  showingFriends: boolean;
  defaultCategory: FriendActivityCategory;
  isOnOfficialTab: boolean;
  onShowNativeActivityChange: (show: boolean) => void;
}

export interface UseFriendsActivityResult {
  category: FriendActivityCategory;
  setCategory: (category: FriendActivityCategory) => void;
  summary: FriendsFilterSummary;
  initialLoading: boolean;
  loading: boolean;
  canLoadMore: boolean;
  filterDegraded: boolean;
  showEmptyBox: boolean;
  refresh: () => Promise<void>;
  searchOlder: () => Promise<void>;
}

/**
 * Manages the Friends Activity tab lifecycle:
 * - Reveals Steam's preloaded cache immediately (0ms) and fast-fills up to 2 x 100-item
 *   batches while skipping hidden official announcement HTTP fetches
 * - Filters out official announcements and empty day groups before paint (zero flicker)
 * - Continues loading older history automatically on genuine downward scroll up to 1 year
 */
export function useFriendsActivity({
  appid,
  ownerDoc,
  nativeActivityEl,
  showingFriends,
  defaultCategory,
  isOnOfficialTab,
  onShowNativeActivityChange,
}: UseFriendsActivityOptions): UseFriendsActivityResult {
  const [category, setCategory] = useState<FriendActivityCategory>(defaultCategory);
  const [summary, setSummary] = useState<FriendsFilterSummary>(() => createEmptyFriendsSummary());
  const [hasMore, setHasMore] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cachedDayCount, setCachedDayCount] = useState(0);
  const [storeAvailable, setStoreAvailable] = useState(true);

  const tokenRef = useRef(0);
  const categoryRef = useRef<FriendActivityCategory>(defaultCategory);
  const defaultCategoryRef = useRef<FriendActivityCategory>(defaultCategory);
  const exhaustedRef = useRef(false);
  const loadingRef = useRef(false);
  const initialLoadingRef = useRef(false);
  const showingFriendsRef = useRef(showingFriends);
  const hydratedAppRef = useRef<number | null>(null);

  categoryRef.current = category;
  defaultCategoryRef.current = defaultCategory;
  showingFriendsRef.current = showingFriends;

  // Reset per-game Friends state when switching apps.
  useEffect(() => {
    tokenRef.current += 1;
    setCategory(defaultCategoryRef.current);
    setSummary(createEmptyFriendsSummary());
    setHasMore(false);
    setExhausted(false);
    setInitialLoading(false);
    setLoading(false);
    setCachedDayCount(0);
    setStoreAvailable(true);
    exhaustedRef.current = false;
    loadingRef.current = false;
    initialLoadingRef.current = false;
    hydratedAppRef.current = null;
    onShowNativeActivityChange(false);

    return () => {
      tokenRef.current += 1;
    };
  }, [appid, onShowNativeActivityChange]);

  // Honor defaultFriendsCategory setting updates whenever the user is on the Official tab.
  useEffect(() => {
    if (isOnOfficialTab) {
      setCategory(defaultCategory);
    }
  }, [defaultCategory, isOnOfficialTab]);

  const syncDom = useCallback(
    (allowExpandDays: boolean) => {
      if (!nativeActivityEl || !nativeActivityEl.isConnected) {
        const empty = createEmptyFriendsSummary();
        setSummary((prev) => (areFriendsSummariesEqual(prev, empty) ? prev : empty));
        setHasMore(false);
        return {
          summary: empty,
          meta: {
            cachedDayCount: 0,
            cachedFriendCount: 0,
            cachedTotalCount: 0,
            hasMoreHistory: false,
            oldestActivityTime: null,
            storeAvailable: false,
          },
        };
      }

      const nextSummary = applyFriendsActivityFilter(nativeActivityEl, categoryRef.current);
      const meta = getNativeFriendsMeta(appid, ownerDoc);
      const nowSec = Math.floor(Date.now() / 1000);

      if (
        !exhaustedRef.current &&
        (!meta.hasMoreHistory || isFriendHistoryPastAgeLimit(meta.oldestActivityTime, nowSec))
      ) {
        exhaustedRef.current = true;
        setExhausted(true);
      }

      if (
        allowExpandDays &&
        nextSummary.setDaysToDisplay &&
        meta.cachedDayCount > 0 &&
        nextSummary.nDaysToDisplay !== null &&
        nextSummary.nDaysToDisplay < meta.cachedDayCount
      ) {
        nextSummary.setDaysToDisplay(meta.cachedDayCount);
      }

      setSummary((prev) => (areFriendsSummariesEqual(prev, nextSummary) ? prev : nextSummary));
      setHasMore(meta.hasMoreHistory);
      setCachedDayCount(meta.cachedDayCount);
      setStoreAvailable(meta.storeAvailable);
      onShowNativeActivityChange(
        shouldRevealNativeFriendsFeed({
          showingFriends: showingFriendsRef.current,
          initialLoading: initialLoadingRef.current,
          storeAvailable: meta.storeAvailable,
          cachedDayCount: meta.cachedDayCount,
          filterMatched: nextSummary.filterMatched,
        })
      );
      return { summary: nextSummary, meta };
    },
    [appid, ownerDoc, nativeActivityEl, onShowNativeActivityChange]
  );

  // Instant zero-latency category re-filtering without triggering network fetches.
  useEffect(() => {
    if (!showingFriends || !nativeActivityEl) return;
    syncDom(false);
  }, [showingFriends, category, nativeActivityEl, syncDom]);

  // Manage native container visibility, pre-paint MutationObserver, initial hydration, and scroll auto-load.
  useEffect(() => {
    if (!showingFriends || !nativeActivityEl) {
      tokenRef.current += 1;
      loadingRef.current = false;
      initialLoadingRef.current = false;
      setInitialLoading(false);
      setLoading(false);
      clearFriendsActivityFilters(nativeActivityEl);
      onShowNativeActivityChange(false);
      return;
    }

    const token = ++tokenRef.current;
    const win = ownerDoc.defaultView ?? window;
    let rafId: number | null = null;
    let scrollRafId: number | null = null;
    const needsInitialLoad = hydratedAppRef.current !== appid;

    const loadNextBatchOnScroll = async () => {
      if (token !== tokenRef.current || loadingRef.current || exhaustedRef.current) {
        return;
      }

      const initialMeta = getNativeFriendsMeta(appid, ownerDoc);
      const initialNow = Math.floor(Date.now() / 1000);
      if (
        !initialMeta.storeAvailable ||
        !initialMeta.hasMoreHistory ||
        isFriendHistoryPastAgeLimit(initialMeta.oldestActivityTime, initialNow)
      ) {
        exhaustedRef.current = true;
        setExhausted(true);
        return;
      }

      loadingRef.current = true;
      setLoading(true);
      let consecutivePureOfficial = 0;
      try {
        for (let step = 0; step < MAX_SCROLL_BURST; step += 1) {
          if (token !== tokenRef.current || exhaustedRef.current) break;

          const before = getNativeFriendsMeta(appid, ownerDoc);
          const nowSec = Math.floor(Date.now() / 1000);
          if (
            !before.storeAvailable ||
            !before.hasMoreHistory ||
            isFriendHistoryPastAgeLimit(before.oldestActivityTime, nowSec)
          ) {
            exhaustedRef.current = true;
            setExhausted(true);
            break;
          }

          const ok = await fetchOlderNativeFriendsActivity(
            appid,
            ownerDoc,
            FRIENDS_FETCH_BATCH_SIZE
          );
          if (!ok || token !== tokenRef.current) break;

          const after = getNativeFriendsMeta(appid, ownerDoc);
          const afterNow = Math.floor(Date.now() / 1000);
          consecutivePureOfficial =
            after.cachedFriendCount > before.cachedFriendCount ? 0 : consecutivePureOfficial + 1;
          const hitEnd =
            !after.hasMoreHistory ||
            didHistoryStall(before, after) ||
            consecutivePureOfficial >= MAX_FRIENDS_PURE_OFFICIAL_FETCHES ||
            isFriendHistoryPastAgeLimit(after.oldestActivityTime, afterNow);

          if (hitEnd) {
            exhaustedRef.current = true;
            setExhausted(true);
          }

          await waitForNextFrame(ownerDoc);
          if (token !== tokenRef.current) return;
          syncDom(true);
          await waitForNextFrame(ownerDoc);
          if (token !== tokenRef.current) return;
          syncDom(true);

          if (hitEnd || !nativeActivityEl.isConnected) break;
          const rect = nativeActivityEl.getBoundingClientRect();
          if (rect.bottom > win.innerHeight + SCROLL_BUFFER_PX) {
            break;
          }
        }
      } finally {
        if (token === tokenRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    };

    const lastScrollTops = new WeakMap<EventTarget, number>();
    const readScrollTop = (target: EventTarget): number | null => {
      if (target === ownerDoc) {
        return ownerDoc.documentElement?.scrollTop ?? ownerDoc.body?.scrollTop ?? 0;
      }
      if (target && typeof (target as HTMLElement).scrollTop === "number") {
        return (target as HTMLElement).scrollTop;
      }
      return null;
    };
    lastScrollTops.set(ownerDoc, readScrollTop(ownerDoc) ?? 0);
    for (let p = nativeActivityEl.parentElement; p; p = p.parentElement) {
      lastScrollTops.set(p, p.scrollTop);
    }

    const handleScroll = (event: Event) => {
      if (token !== tokenRef.current) {
        return;
      }
      // Only react to scroll events from the actual container wrapping nativeActivityEl
      // (ignore scrolling in the left Steam library sidebar or unrelated panels).
      const target = event.target;
      if (
        !target ||
        (target !== ownerDoc &&
          target !== ownerDoc.documentElement &&
          target !== ownerDoc.body &&
          !(
            typeof (target as Node).contains === "function" &&
            (target as Node).contains(nativeActivityEl)
          ))
      ) {
        return;
      }
      const currentTop = readScrollTop(target);
      if (currentTop !== null) {
        const prevTop = lastScrollTops.get(target);
        lastScrollTops.set(target, currentTop);
        // Only trigger on genuine downward scroll; ignore upward scrolling or browser scrollTop clamping.
        if (prevTop !== undefined && currentTop <= prevTop) {
          return;
        }
      }
      if (loadingRef.current || exhaustedRef.current) {
        return;
      }
      if (scrollRafId !== null) return;
      scrollRafId = win.requestAnimationFrame(() => {
        scrollRafId = null;
        if (
          token !== tokenRef.current ||
          loadingRef.current ||
          exhaustedRef.current ||
          !nativeActivityEl.isConnected
        ) {
          return;
        }
        const rect = nativeActivityEl.getBoundingClientRect();
        if (rect.height > 0 && rect.bottom <= win.innerHeight + SCROLL_BUFFER_PX) {
          void loadNextBatchOnScroll();
        }
      });
    };

    ownerDoc.addEventListener("scroll", handleScroll, { capture: true, passive: true });

    const scheduleSync = () => {
      if (rafId !== null) win.cancelAnimationFrame(rafId);
      rafId = win.requestAnimationFrame(() => {
        rafId = null;
        if (token !== tokenRef.current) return;
        syncDom(true);
      });
    };

    const MutationObs = win.MutationObserver ?? window.MutationObserver;
    let observer: MutationObserver | null = null;
    if (typeof MutationObs === "function") {
      observer = new MutationObs(() => {
        if (token !== tokenRef.current) return;
        // Apply opt-in DOM visibility synchronously in microtask (before paint) to prevent flicker.
        applyFriendsActivityFilter(nativeActivityEl, categoryRef.current);
        scheduleSync();
      });
      observer.observe(nativeActivityEl, { childList: true, subtree: true });
    }

    const initialCheck = syncDom(true);
    const immediateDecision = evaluateFriendsInitialLoad({
      hasMoreHistory: initialCheck.meta.hasMoreHistory,
      storeAvailable: initialCheck.meta.storeAvailable,
      cachedFriendCount: initialCheck.meta.cachedFriendCount,
      fetchesDone: 0,
      consecutivePureOfficialFetches: 0,
      oldestActivityTime: initialCheck.meta.oldestActivityTime,
      nowSeconds: Math.floor(Date.now() / 1000),
    });

    const revealIfSafe = (meta: NativeFriendsMeta, nextSummary: FriendsFilterSummary) => {
      onShowNativeActivityChange(
        shouldRevealNativeFriendsFeed({
          showingFriends: true,
          initialLoading: initialLoadingRef.current,
          storeAvailable: meta.storeAvailable,
          cachedDayCount: meta.cachedDayCount,
          filterMatched: nextSummary.filterMatched,
        })
      );
    };

    if (!needsInitialLoad) {
      // Returning to an already-hydrated Friends tab: preserve exhausted state and reveal if filter matched.
      initialLoadingRef.current = false;
      setInitialLoading(false);
      revealIfSafe(initialCheck.meta, initialCheck.summary);
    } else if (initialCheck.meta.cachedDayCount > 0 && immediateDecision.action === "done") {
      exhaustedRef.current = immediateDecision.exhausted;
      setExhausted(immediateDecision.exhausted);
      hydratedAppRef.current = appid;
      initialLoadingRef.current = false;
      setInitialLoading(false);
      revealIfSafe(initialCheck.meta, initialCheck.summary);
    } else {
      const hasCachedCards = initialCheck.meta.cachedDayCount > 0;
      loadingRef.current = true;
      setLoading(true);
      if (hasCachedCards) {
        // Reveal preloaded cache at 0ms (if filter matched) while fast-filling older batches.
        initialLoadingRef.current = false;
        setInitialLoading(false);
        revealIfSafe(initialCheck.meta, initialCheck.summary);
      } else {
        initialLoadingRef.current = true;
        setInitialLoading(true);
        onShowNativeActivityChange(false);
      }

      void (async () => {
        let fetchesDone = 0;
        let consecutivePureOfficial = 0;
        let ready = false;

        try {
          ready = await waitForNativeFriendsActivityReady(
            appid,
            ownerDoc,
            () => token !== tokenRef.current
          );
          if (token !== tokenRef.current) return;

          let meta = getNativeFriendsMeta(appid, ownerDoc);
          if (meta.cachedDayCount > 0 && initialLoadingRef.current) {
            initialLoadingRef.current = false;
            setInitialLoading(false);
            await waitForNextFrame(ownerDoc);
            if (token !== tokenRef.current) return;
            syncDom(true);
          }

          if (!ready && meta.cachedDayCount === 0) {
            return;
          }

          while (token === tokenRef.current) {
            const decision = evaluateFriendsInitialLoad({
              hasMoreHistory: meta.hasMoreHistory,
              storeAvailable: meta.storeAvailable,
              cachedFriendCount: meta.cachedFriendCount,
              fetchesDone,
              consecutivePureOfficialFetches: consecutivePureOfficial,
              oldestActivityTime: meta.oldestActivityTime,
              nowSeconds: Math.floor(Date.now() / 1000),
            });

            if (decision.action === "done") {
              exhaustedRef.current = decision.exhausted;
              setExhausted(decision.exhausted);
              hydratedAppRef.current = appid;
              break;
            }

            const before = meta;
            const ok = await fetchOlderNativeFriendsActivity(
              appid,
              ownerDoc,
              FRIENDS_FETCH_BATCH_SIZE
            );
            if (!ok || token !== tokenRef.current) break;
            fetchesDone += 1;

            meta = getNativeFriendsMeta(appid, ownerDoc);
            if (didHistoryStall(before, meta)) {
              if (!meta.hasMoreHistory) {
                exhaustedRef.current = true;
                setExhausted(true);
              }
              hydratedAppRef.current = appid;
              break;
            }

            consecutivePureOfficial =
              meta.cachedFriendCount > before.cachedFriendCount ? 0 : consecutivePureOfficial + 1;

            await waitForNextFrame(ownerDoc);
            if (token !== tokenRef.current) return;
            syncDom(true);
            await waitForNextFrame(ownerDoc);
            if (token !== tokenRef.current) return;
            syncDom(true);
          }

          if (token !== tokenRef.current) return;
          syncDom(true);
          await waitForNextFrame(ownerDoc);
          if (token !== tokenRef.current) return;
        } finally {
          if (token === tokenRef.current) {
            if (ready) {
              hydratedAppRef.current = appid;
            }
            loadingRef.current = false;
            initialLoadingRef.current = false;
            setLoading(false);
            setInitialLoading(false);
            syncDom(true);
          }
        }
      })();
    }

    return () => {
      tokenRef.current += 1;
      if (rafId !== null) win.cancelAnimationFrame(rafId);
      if (scrollRafId !== null) win.cancelAnimationFrame(scrollRafId);
      ownerDoc.removeEventListener("scroll", handleScroll, true);
      observer?.disconnect();
    };
  }, [showingFriends, appid, ownerDoc, nativeActivityEl, syncDom, onShowNativeActivityChange]);

  // Clean up native DOM attributes if component unmounts.
  useEffect(() => {
    return () => {
      clearFriendsActivityFilters(nativeActivityEl);
      onShowNativeActivityChange(false);
    };
  }, [nativeActivityEl, onShowNativeActivityChange]);

  const refresh = useCallback(async () => {
    const token = tokenRef.current;
    exhaustedRef.current = false;
    loadingRef.current = true;
    setExhausted(false);
    setLoading(true);
    try {
      await refreshNativeFriendsActivity(appid, ownerDoc, () => token !== tokenRef.current);
      if (token !== tokenRef.current) return;
      await waitForNextFrame(ownerDoc);
      if (token !== tokenRef.current) return;
      syncDom(true);
    } finally {
      if (token === tokenRef.current) {
        loadingRef.current = false;
        setLoading(false);
        syncDom(false);
      }
    }
  }, [appid, ownerDoc, syncDom]);

  const searchOlder = useCallback(async () => {
    if (loadingRef.current || exhaustedRef.current || !nativeActivityEl) return;
    const token = tokenRef.current;
    loadingRef.current = true;
    setLoading(true);
    let consecutivePureOfficial = 0;

    try {
      for (let step = 0; step < MAX_EMPTY_SEARCH_BATCHES; step += 1) {
        if (token !== tokenRef.current || exhaustedRef.current) break;
        const before = getNativeFriendsMeta(appid, ownerDoc);
        const nowSec = Math.floor(Date.now() / 1000);
        if (
          !before.storeAvailable ||
          !before.hasMoreHistory ||
          isFriendHistoryPastAgeLimit(before.oldestActivityTime, nowSec)
        ) {
          exhaustedRef.current = true;
          setExhausted(true);
          break;
        }

        const ok = await fetchOlderNativeFriendsActivity(appid, ownerDoc, FRIENDS_FETCH_BATCH_SIZE);
        if (!ok || token !== tokenRef.current) break;

        const after = getNativeFriendsMeta(appid, ownerDoc);
        const afterNow = Math.floor(Date.now() / 1000);
        consecutivePureOfficial =
          after.cachedFriendCount > before.cachedFriendCount ? 0 : consecutivePureOfficial + 1;
        const hitEnd =
          !after.hasMoreHistory ||
          didHistoryStall(before, after) ||
          consecutivePureOfficial >= MAX_FRIENDS_PURE_OFFICIAL_FETCHES ||
          isFriendHistoryPastAgeLimit(after.oldestActivityTime, afterNow);

        if (hitEnd) {
          exhaustedRef.current = true;
          setExhausted(true);
        }

        await waitForNextFrame(ownerDoc);
        if (token !== tokenRef.current) return;
        syncDom(true);
        await waitForNextFrame(ownerDoc);
        if (token !== tokenRef.current) return;
        const synced = syncDom(true);

        if (hitEnd || synced.summary.visibleCount > 0) {
          break;
        }
      }
    } finally {
      if (token === tokenRef.current) {
        loadingRef.current = false;
        setLoading(false);
        syncDom(false);
      }
    }
  }, [appid, ownerDoc, nativeActivityEl, syncDom]);

  const canLoadMore = hasMore && !exhausted;
  const filterDegraded =
    !initialLoading &&
    !loading &&
    !summary.filterMatched &&
    (!storeAvailable || cachedDayCount > 0);
  const showEmptyBox =
    !initialLoading &&
    !loading &&
    !filterDegraded &&
    summary.visibleCount === 0 &&
    ((category !== "all" && summary.counts.all > 0) || summary.hiddenOfficialCount > 0);

  return {
    category,
    setCategory,
    summary,
    initialLoading,
    loading,
    canLoadMore,
    filterDegraded,
    showEmptyBox,
    refresh,
    searchOlder,
  };
}
