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
  refreshNativeFriendsActivity,
  type FriendsFilterSummary,
} from "./friendsActivity";

const SCROLL_BUFFER_PX = 320;

function areFriendsSummariesEqual(a: FriendsFilterSummary, b: FriendsFilterSummary): boolean {
  return (
    a.visibleCount === b.visibleCount &&
    a.hiddenOfficialCount === b.hiddenOfficialCount &&
    a.renderedDayCount === b.renderedDayCount &&
    a.visibleDayCount === b.visibleDayCount &&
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
  showEmptyBox: boolean;
  refresh: () => Promise<void>;
}

/**
 * Manages the Friends Activity tab lifecycle:
 * - Opens immediately from Steam's preloaded 100-item cache (0ms)
 * - Filters out official announcements and empty day groups before paint (zero flicker)
 * - Loads older history automatically on downward scroll up to 1 year or first empty batch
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

  const tokenRef = useRef(0);
  const categoryRef = useRef<FriendActivityCategory>(defaultCategory);
  const defaultCategoryRef = useRef<FriendActivityCategory>(defaultCategory);
  const exhaustedRef = useRef(false);
  const loadingRef = useRef(false);
  const hydratedAppRef = useRef<number | null>(null);

  categoryRef.current = category;
  defaultCategoryRef.current = defaultCategory;

  // Reset per-game Friends state when switching apps.
  useEffect(() => {
    tokenRef.current += 1;
    setCategory(defaultCategoryRef.current);
    setSummary(createEmptyFriendsSummary());
    setHasMore(false);
    setExhausted(false);
    setInitialLoading(false);
    setLoading(false);
    exhaustedRef.current = false;
    loadingRef.current = false;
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
        nextSummary.nDaysToDisplay !== meta.cachedDayCount
      ) {
        nextSummary.setDaysToDisplay(meta.cachedDayCount);
      }

      setSummary((prev) => (areFriendsSummariesEqual(prev, nextSummary) ? prev : nextSummary));
      setHasMore(meta.hasMoreHistory);
      return { summary: nextSummary, meta };
    },
    [appid, ownerDoc, nativeActivityEl]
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

      const before = getNativeFriendsMeta(appid, ownerDoc);
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        !before.storeAvailable ||
        !before.hasMoreHistory ||
        isFriendHistoryPastAgeLimit(before.oldestActivityTime, nowSec)
      ) {
        exhaustedRef.current = true;
        setExhausted(true);
        return;
      }

      loadingRef.current = true;
      setLoading(true);
      try {
        const ok = await fetchOlderNativeFriendsActivity(
          appid,
          ownerDoc,
          FRIENDS_FETCH_BATCH_SIZE
        );
        if (!ok || token !== tokenRef.current) return;

        const after = getNativeFriendsMeta(appid, ownerDoc);
        const afterNow = Math.floor(Date.now() / 1000);
        const hitEnd =
          !after.hasMoreHistory ||
          after.cachedFriendCount <= before.cachedFriendCount ||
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
      } finally {
        if (token === tokenRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    };

    const handleScroll = () => {
      if (token !== tokenRef.current || loadingRef.current || exhaustedRef.current) {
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

    if (!needsInitialLoad) {
      // Returning to an already-hydrated Friends tab: preserve exhausted state and reveal immediately.
      setInitialLoading(false);
      onShowNativeActivityChange(true);
    } else if (initialCheck.meta.cachedDayCount > 0 && immediateDecision.action === "done") {
      exhaustedRef.current = immediateDecision.exhausted;
      setExhausted(immediateDecision.exhausted);
      hydratedAppRef.current = appid;
      setInitialLoading(false);
      onShowNativeActivityChange(true);
    } else {
      // Only show loading state when Steam's initial cache hasn't hydrated yet or has 0 friend items.
      loadingRef.current = true;
      setInitialLoading(true);
      setLoading(true);
      onShowNativeActivityChange(false);

      void (async () => {
        let fetchesDone = 0;
        let consecutivePureOfficial = 0;

        try {
          let meta = getNativeFriendsMeta(appid, ownerDoc);
          if (meta.cachedDayCount === 0 && meta.storeAvailable) {
            await refreshNativeFriendsActivity(appid, ownerDoc);
            if (token !== tokenRef.current) return;
            meta = getNativeFriendsMeta(appid, ownerDoc);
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

            const beforeFriends = meta.cachedFriendCount;
            const beforeTotal = meta.cachedTotalCount;
            const beforeDays = meta.cachedDayCount;

            const ok = await fetchOlderNativeFriendsActivity(
              appid,
              ownerDoc,
              FRIENDS_FETCH_BATCH_SIZE
            );
            if (!ok || token !== tokenRef.current) break;
            fetchesDone += 1;

            meta = getNativeFriendsMeta(appid, ownerDoc);
            if (meta.cachedTotalCount <= beforeTotal && meta.cachedDayCount <= beforeDays) {
              exhaustedRef.current = true;
              setExhausted(true);
              hydratedAppRef.current = appid;
              break;
            }

            consecutivePureOfficial =
              meta.cachedFriendCount > beforeFriends ? 0 : consecutivePureOfficial + 1;
          }

          if (token !== tokenRef.current) return;
          syncDom(true);
          await waitForNextFrame(ownerDoc);
          if (token !== tokenRef.current) return;
        } finally {
          if (token === tokenRef.current) {
            loadingRef.current = false;
            syncDom(true);
            setLoading(false);
            setInitialLoading(false);
            onShowNativeActivityChange(true);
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
    exhaustedRef.current = false;
    loadingRef.current = true;
    setExhausted(false);
    setLoading(true);
    try {
      await refreshNativeFriendsActivity(appid, ownerDoc);
      await waitForNextFrame(ownerDoc);
      syncDom(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
      syncDom(false);
    }
  }, [appid, ownerDoc, syncDom]);

  const canLoadMore = hasMore && !exhausted;
  const showEmptyBox =
    !initialLoading &&
    !loading &&
    summary.visibleCount === 0 &&
    ((category !== "all" && summary.counts.all > 0) || summary.hiddenOfficialCount > 0);

  return {
    category,
    setCategory,
    summary,
    initialLoading,
    loading,
    canLoadMore,
    showEmptyBox,
    refresh,
  };
}
