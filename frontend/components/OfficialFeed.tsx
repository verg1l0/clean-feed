import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getMessages } from "../i18n";
import { getSettings, subscribeSettings } from "../settings";
import {
  advanceCountersAfterPage,
  evaluateAutoLoad,
  isAnyFilterActive,
  type AutoLoadCounters,
} from "../steam/autoLoadPolicy";
import {
  getSteamLanguage,
  openNativeInLibraryEventModal,
} from "../steam/context";
import {
  countByCategory,
  filterEvents,
  getAvailableYears,
  getOrCreateAppCache,
  getTargetCutoffSeconds,
  loadInitialEvents,
  loadOlderEvents,
  updateAppFilter,
} from "../steam/eventsApi";
import { FRIEND_ACTIVITY_CATEGORIES } from "../steam/friendsActivity";
import { useFriendsActivity } from "../steam/useFriendsActivity";
import {
  DEFAULT_FILTER_STATE,
  type EventCategory,
  type FeedFilterState,
  type FeedTab,
  type OfficialEvent,
  type PluginSettings,
  type TimeRangeFilter,
} from "../types";
import { EventCard } from "./EventCard";
import { EventDetailModal } from "./EventDetailModal";

interface OfficialFeedProps {
  appid: number;
  ownerDoc: Document;
  nativeActivityEl: HTMLElement | null;
  onShowNativeActivityChange: (show: boolean) => void;
}

const CATEGORIES: EventCategory[] = ["all", "major", "update", "news", "event", "promo"];
const SENTINEL_BUFFER_PX = 320;

function waitForNextFrame(doc: Document): Promise<void> {
  const win = doc.defaultView ?? window;
  return new Promise((resolve) => {
    win.requestAnimationFrame(() => resolve());
  });
}

function isSentinelNearViewport(sentinel: HTMLElement | null, doc: Document): boolean {
  if (!sentinel || !sentinel.isConnected) return false;
  const win = doc.defaultView ?? window;
  const rect = sentinel.getBoundingClientRect();
  return rect.top <= win.innerHeight + SENTINEL_BUFFER_PX;
}

export function OfficialFeed({
  appid,
  ownerDoc,
  nativeActivityEl,
  onShowNativeActivityChange,
}: OfficialFeedProps): React.ReactElement {
  const steamLanguage = useMemo(() => getSteamLanguage(), []);
  const messages = useMemo(() => getMessages(steamLanguage), [steamLanguage]);

  const [settings, setSettings] = useState<PluginSettings>(() => getSettings());
  const [, setRevision] = useState(0);
  const [activeTab, setActiveTab] = useState<FeedTab>("official");
  const [modalIndex, setModalIndex] = useState<number | null>(null);
  const [autoLoading, setAutoLoading] = useState(false);
  const [pausedByBudget, setPausedByBudget] = useState(false);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const sentinelVisibleRef = useRef(false);
  const countersRef = useRef<AutoLoadCounters>({ burstPages: 0, consecutiveEmptyPages: 0 });
  const pumpTokenRef = useRef(0);
  const pumpingRef = useRef(false);
  const prevAutoConvertRef = useRef(settings.autoConvertChinese);

  const forceUpdate = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  const resetAutoLoadState = useCallback((cancelRunning: boolean) => {
    if (cancelRunning) {
      pumpTokenRef.current += 1;
      pumpingRef.current = false;
      setAutoLoading(false);
    }
    countersRef.current = { burstPages: 0, consecutiveEmptyPages: 0 };
    setPausedByBudget(false);
  }, []);

  useEffect(() => subscribeSettings(setSettings), []);

  useEffect(() => {
    if (prevAutoConvertRef.current === settings.autoConvertChinese) return;
    prevAutoConvertRef.current = settings.autoConvertChinese;
    resetAutoLoadState(true);
    loadInitialEvents(appid, true).then(() => forceUpdate());
    forceUpdate();
  }, [appid, settings.autoConvertChinese, resetAutoLoadState, forceUpdate]);

  useEffect(() => {
    let active = true;
    resetAutoLoadState(true);
    setActiveTab("official");
    setModalIndex(null);

    const cache = getOrCreateAppCache(appid);
    if (cache.items.length === 0 && !cache.loading) {
      loadInitialEvents(appid).then(() => {
        if (active) forceUpdate();
      });
      forceUpdate();
    } else {
      forceUpdate();
    }

    return () => {
      active = false;
      pumpTokenRef.current += 1;
      pumpingRef.current = false;
    };
  }, [appid, resetAutoLoadState, forceUpdate]);

  useEffect(() => {
    if (!settings.showFriendsTab && activeTab !== "official") {
      setActiveTab("official");
    }
  }, [settings.showFriendsTab, activeTab]);

  const cache = getOrCreateAppCache(appid);
  const filter = cache.filter;
  const effectiveTab: FeedTab = settings.showFriendsTab ? activeTab : "official";
  const showingFriends = effectiveTab === "friends" && !filter.collapsed;

  const friends = useFriendsActivity({
    appid,
    ownerDoc,
    nativeActivityEl,
    showingFriends,
    defaultCategory: settings.defaultFriendsCategory,
    isOnOfficialTab: effectiveTab === "official",
    onShowNativeActivityChange,
  });

  const setFilter = useCallback(
    (patch: Partial<FeedFilterState>) => {
      updateAppFilter(appid, patch);
      resetAutoLoadState(true);
      forceUpdate();
    },
    [appid, resetAutoLoadState, forceUpdate]
  );

  const pumpLoad = useCallback(
    async (forceCheckGeometry = false) => {
      if (pumpingRef.current) return;
      pumpingRef.current = true;
      const token = pumpTokenRef.current;

      try {
        while (token === pumpTokenRef.current) {
          const state = getOrCreateAppCache(appid);
          if (forceCheckGeometry || sentinelRef.current) {
            sentinelVisibleRef.current = isSentinelNearViewport(sentinelRef.current, ownerDoc);
          }

          const tail = state.items[state.items.length - 1];
          const decision = evaluateAutoLoad({
            collapsed: state.filter.collapsed,
            hasMore: state.hasMore,
            loading: state.loading || state.loadingMore,
            hasError: Boolean(state.error),
            loadedCount: state.items.length,
            filter: state.filter,
            oldestPostTime: tail ? tail.postTime : null,
            timeCutoffSeconds: getTargetCutoffSeconds(state.filter.timeRange),
            sentinelNearViewport: sentinelVisibleRef.current,
            counters: countersRef.current,
          });

          if (decision.action === "pause-budget") {
            setPausedByBudget(true);
            break;
          }

          if (decision.action === "idle") {
            if (decision.resetCounters) {
              countersRef.current = { burstPages: 0, consecutiveEmptyPages: 0 };
              setPausedByBudget(false);
            }
            break;
          }

          const beforeMatches = filterEvents(state.items, state.filter).length;
          setPausedByBudget(false);
          setAutoLoading(true);

          const promise = loadOlderEvents(appid);
          forceUpdate();
          await promise;
          if (token !== pumpTokenRef.current) return;
          forceUpdate();

          // Wait one frame for newly rendered cards to expand layout before re-measuring sentinel.
          await waitForNextFrame(ownerDoc);
          if (token !== pumpTokenRef.current) return;

          const afterState = getOrCreateAppCache(appid);
          const afterMatches = filterEvents(afterState.items, afterState.filter).length;
          countersRef.current = advanceCountersAfterPage(
            countersRef.current,
            beforeMatches,
            afterMatches
          );

          sentinelVisibleRef.current = isSentinelNearViewport(sentinelRef.current, ownerDoc);
          if (!sentinelVisibleRef.current) {
            const cutoff = getTargetCutoffSeconds(afterState.filter.timeRange);
            const afterTail = afterState.items[afterState.items.length - 1];
            const stillNeedsTime =
              cutoff !== null && Boolean(afterTail && afterTail.postTime > cutoff);
            if (!stillNeedsTime) {
              countersRef.current = { burstPages: 0, consecutiveEmptyPages: 0 };
              break;
            }
          }
        }
      } finally {
        if (token === pumpTokenRef.current) {
          pumpingRef.current = false;
          setAutoLoading(false);
        }
      }
    },
    [appid, ownerDoc, forceUpdate]
  );

  const handleRefresh = useCallback(async () => {
    resetAutoLoadState(true);
    setModalIndex(null);
    const promise = loadInitialEvents(appid, true);
    forceUpdate();
    await promise;
    forceUpdate();
  }, [appid, resetAutoLoadState, forceUpdate]);

  const handleManualLoadMore = useCallback(() => {
    countersRef.current = { burstPages: 0, consecutiveEmptyPages: 0 };
    setPausedByBudget(false);
    sentinelVisibleRef.current = true;
    void pumpLoad(true);
  }, [pumpLoad]);

  const years = useMemo(() => getAvailableYears(cache.items), [cache.items, cache.items.length]);

  const categoryCounts = useMemo(
    () => countByCategory(cache.items, { query: filter.query, timeRange: filter.timeRange }),
    [cache.items, cache.items.length, filter.query, filter.timeRange]
  );

  const filteredEvents = useMemo(
    () => filterEvents(cache.items, filter),
    [cache.items, cache.items.length, filter.query, filter.category, filter.timeRange]
  );

  const hasActiveFilters = isAnyFilterActive(filter);

  // Single IntersectionObserver watching the always-mounted footer sentinel.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (
      effectiveTab !== "official" ||
      !sentinel ||
      filter.collapsed ||
      !cache.hasMore ||
      cache.loading ||
      cache.error
    ) {
      sentinelVisibleRef.current = false;
      return;
    }

    const IO = ownerDoc.defaultView?.IntersectionObserver ?? window.IntersectionObserver;
    if (typeof IO !== "function") return;

    const observer = new IO(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        const wasVisible = sentinelVisibleRef.current;
        sentinelVisibleRef.current = visible;

        if (!visible) {
          // Cards pushed the sentinel below viewport; clear burst budget for the next scroll.
          countersRef.current = { burstPages: 0, consecutiveEmptyPages: 0 };
          setPausedByBudget(false);
          return;
        }

        if (!wasVisible && !pausedByBudget) {
          // User scrolled down to the bottom sentinel: start a fresh scroll burst.
          countersRef.current.burstPages = 0;
          void pumpLoad(false);
        }
      },
      { rootMargin: `${SENTINEL_BUFFER_PX}px 0px` }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    ownerDoc,
    effectiveTab,
    filter.collapsed,
    cache.hasMore,
    cache.loading,
    cache.error,
    cache.fetchedAt,
    pausedByBudget,
    pumpLoad,
  ]);

  // Unified trigger whenever filter/query/category/timeRange or initial fetch completes.
  useEffect(() => {
    if (
      effectiveTab !== "official" ||
      filter.collapsed ||
      !cache.hasMore ||
      cache.loading ||
      cache.error ||
      cache.items.length === 0
    ) {
      return;
    }

    const delayMs = filter.query.trim() ? 260 : 0;
    const timer = window.setTimeout(() => {
      void pumpLoad(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    appid,
    effectiveTab,
    filter.collapsed,
    filter.query,
    filter.category,
    filter.timeRange,
    cache.fetchedAt,
    cache.hasMore,
    cache.loading,
    cache.error,
    pumpLoad,
  ]);

  const handleOpenEvent = useCallback(
    (event: OfficialEvent) => {
      if (settings.openMode === "native-modal") {
        const opened = openNativeInLibraryEventModal(event, ownerDoc);
        if (opened) return;
      }
      const index = filteredEvents.findIndex((item) => item.gid === event.gid);
      if (index !== -1) {
        setModalIndex(index);
      }
    },
    [settings.openMode, ownerDoc, filteredEvents]
  );

  const isWorking = autoLoading || cache.loadingMore;

  return (
    <div className="oac-root">
      <div className="oac-header">
        {settings.showFriendsTab ? (
          <div className="oac-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "official"}
              className={`oac-mode-tab${effectiveTab === "official" ? " oac-mode-tab-active" : ""}`}
              onClick={() => {
                if (filter.collapsed) {
                  setFilter({ collapsed: false });
                }
                setActiveTab("official");
              }}
            >
              {messages.sectionTitle}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "friends"}
              className={`oac-mode-tab${effectiveTab === "friends" ? " oac-mode-tab-active" : ""}`}
              onClick={() => {
                if (filter.collapsed) {
                  setFilter({ collapsed: false });
                }
                setActiveTab("friends");
              }}
            >
              {messages.friendsTabTitle}
            </button>
          </div>
        ) : (
          <span className="oac-header-title">{messages.sectionTitle}</span>
        )}
        {effectiveTab === "official" && cache.items.length > 0 && (
          <span className="oac-header-count">
            {hasActiveFilters
              ? `${filteredEvents.length} / ${messages.sectionBadge(cache.items.length, cache.hasMore)}`
              : messages.sectionBadge(cache.items.length, cache.hasMore)}
          </span>
        )}
        {effectiveTab === "friends" && !friends.initialLoading && friends.summary.counts.all > 0 && (
          <span className="oac-header-count">
            {friends.category !== "all"
              ? `${friends.summary.visibleCount} / ${messages.sectionBadge(friends.summary.counts.all, friends.canLoadMore)}`
              : messages.sectionBadge(friends.summary.counts.all, friends.canLoadMore)}
          </span>
        )}
        {effectiveTab === "friends" &&
          !friends.initialLoading &&
          friends.loading &&
          friends.summary.visibleCount > 0 && (
            <span className="oac-header-loading">{messages.friendsLoadingOlder}</span>
          )}
        <div className="oac-header-rule" />
        <div className="oac-header-actions">
          <button
            type="button"
            className="oac-icon-btn"
            disabled={effectiveTab === "official" ? cache.loading : friends.loading}
            onClick={effectiveTab === "official" ? handleRefresh : friends.refresh}
            title={messages.refresh}
          >
            ↻ {messages.refresh}
          </button>
          <button
            type="button"
            className="oac-icon-btn"
            onClick={() => setFilter({ collapsed: !filter.collapsed })}
          >
            {filter.collapsed ? messages.expand : messages.collapse}
          </button>
        </div>
      </div>

      {!filter.collapsed && effectiveTab === "friends" && (
        <>
          <div className="oac-toolbar oac-friends-toolbar">
            <div className="oac-pills" role="tablist">
              {FRIEND_ACTIVITY_CATEGORIES.map((category) => {
                const active = friends.category === category;
                const count = friends.summary.counts[category];
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`oac-pill${active ? " oac-pill-active" : ""}`}
                    onClick={() => friends.setCategory(category)}
                  >
                    <span>{messages.friendsCategories[category]}</span>
                    {!friends.initialLoading && friends.summary.counts.all > 0 && (
                      <span className="oac-pill-count">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {(friends.initialLoading || (friends.loading && friends.summary.visibleCount === 0)) && (
            <div className="oac-state-box">
              <div className="oac-loading-inline">
                {friends.initialLoading
                  ? messages.friendsLoadingInitial
                  : messages.friendsLoadingOlder}
              </div>
            </div>
          )}

          {friends.filterDegraded && (
            <div className="oac-state-box">
              <div className="oac-state-title">{messages.friendsFilterUnavailable}</div>
              <div className="oac-state-actions">
                <button
                  type="button"
                  className="oac-btn oac-btn-primary"
                  onClick={() => setActiveTab("official")}
                >
                  {messages.sectionTitle}
                </button>
              </div>
            </div>
          )}

          {friends.showEmptyBox && (
            <div className="oac-state-box">
              <div className="oac-state-title">
                {friends.canLoadMore
                  ? messages.friendsNoMatchesRecent
                  : friends.category === "games_cards" && friends.summary.counts.all > 0
                    ? messages.friendsNoGamesCards
                    : friends.category !== "all" && friends.summary.counts.all > 0
                      ? messages.friendsNoMatches
                      : messages.friendsNoEvents}
              </div>
              {(friends.canLoadMore ||
                (friends.category !== "all" && friends.summary.counts.all > 0)) && (
                <div className="oac-state-actions">
                  {friends.canLoadMore && (
                    <button
                      type="button"
                      className="oac-btn oac-btn-primary"
                      onClick={() => void friends.searchOlder()}
                    >
                      {messages.friendsSearchOlder}
                    </button>
                  )}
                  {friends.category !== "all" && friends.summary.counts.all > 0 && (
                    <button
                      type="button"
                      className="oac-btn"
                      onClick={() => friends.setCategory("all")}
                    >
                      {messages.friendsShowAll}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {!filter.collapsed && effectiveTab === "official" && (
        <>
          <div className="oac-toolbar">
            <div className="oac-toolbar-row">
              <div className="oac-search-wrap">
                <svg
                  className="oac-search-icon"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.6" />
                  <path
                    d="M11 11L14.2 14.2"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
                <input
                  className="oac-search-input"
                  type="text"
                  value={filter.query}
                  placeholder={messages.searchPlaceholder}
                  onChange={(e) => setFilter({ query: e.target.value })}
                />
                {filter.query && (
                  <button
                    type="button"
                    className="oac-search-clear"
                    title={messages.clearSearch}
                    aria-label={messages.clearSearch}
                    onClick={() => setFilter({ query: "" })}
                  >
                    ×
                  </button>
                )}
              </div>

              <select
                className="oac-select"
                value={filter.timeRange}
                onChange={(e) => setFilter({ timeRange: e.target.value as TimeRangeFilter })}
              >
                <option value="all">{messages.allTime}</option>
                <option value="7d">{messages.last7Days}</option>
                <option value="30d">{messages.last30Days}</option>
                <option value="90d">{messages.last90Days}</option>
                <option value="365d">{messages.lastYear}</option>
                {years.map((year) => (
                  <option key={year} value={`year:${year}`}>
                    {messages.yearOption(year)}
                  </option>
                ))}
              </select>
            </div>

            <div className="oac-pills" role="tablist">
              {CATEGORIES.map((category) => {
                const active = filter.category === category;
                const count = categoryCounts[category];
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`oac-pill${active ? " oac-pill-active" : ""}`}
                    onClick={() => setFilter({ category })}
                  >
                    <span>{messages.categories[category]}</span>
                    {cache.items.length > 0 && (
                      <span className="oac-pill-count">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {cache.loading && cache.items.length === 0 ? (
            <div className="oac-state-box">{messages.loadingInitial}</div>
          ) : cache.error && cache.items.length === 0 ? (
            <div className="oac-state-box">
              <div className="oac-state-title">{messages.errorTitle}</div>
              <div className="oac-state-hint">{cache.error}</div>
              <div className="oac-state-actions">
                <button
                  type="button"
                  className="oac-btn oac-btn-primary"
                  onClick={handleRefresh}
                >
                  {messages.retry}
                </button>
              </div>
            </div>
          ) : cache.items.length === 0 ? (
            <div className="oac-state-box">{messages.noEvents}</div>
          ) : (
            <>
              {filteredEvents.length === 0 ? (
                <div className="oac-state-box">
                  {isWorking ? (
                    <div className="oac-loading-inline">
                      {messages.autoSearchingOlder(cache.items.length)}
                    </div>
                  ) : (
                    <>
                      <div className="oac-state-title">{messages.noFilterMatches}</div>
                      {cache.hasMore && (
                        <div className="oac-state-hint">
                          {messages.noFilterMatchesHint(cache.items.length)}
                        </div>
                      )}
                      <div className="oac-state-actions">
                        <button
                          type="button"
                          className="oac-btn"
                          onClick={() =>
                            setFilter({
                              query: DEFAULT_FILTER_STATE.query,
                              category: DEFAULT_FILTER_STATE.category,
                              timeRange: DEFAULT_FILTER_STATE.timeRange,
                            })
                          }
                        >
                          {messages.resetFilters}
                        </button>
                        {cache.hasMore && (
                          <button
                            type="button"
                            className="oac-btn oac-btn-primary"
                            onClick={handleManualLoadMore}
                          >
                            {messages.continueSearchOlder(cache.items.length)}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="oac-list">
                  {filteredEvents.map((event) => (
                    <EventCard
                      key={event.gid}
                      event={event}
                      searchQuery={filter.query}
                      steamLanguage={steamLanguage}
                      messages={messages}
                      onOpen={handleOpenEvent}
                    />
                  ))}
                </div>
              )}

              <div className="oac-footer">
                {cache.error ? (
                  <button
                    type="button"
                    className="oac-btn"
                    onClick={handleManualLoadMore}
                  >
                    {messages.retry}
                  </button>
                ) : (
                  <>
                    {isWorking && filteredEvents.length > 0 && (
                      <span className="oac-loading-inline">
                        {hasActiveFilters
                          ? messages.autoSearchingOlder(cache.items.length)
                          : messages.loadingMore}
                      </span>
                    )}
                    {cache.hasMore ? (
                      <>
                        {pausedByBudget && !isWorking && filteredEvents.length > 0 && (
                          <button
                            type="button"
                            className="oac-btn"
                            onClick={handleManualLoadMore}
                          >
                            {messages.continueSearchOlder(cache.items.length)}
                          </button>
                        )}
                        <div ref={sentinelRef} className="oac-sentinel" aria-hidden="true" />
                      </>
                    ) : (
                      filteredEvents.length > 0 && (
                        <div className="oac-end-line">
                          {messages.endOfFeed(cache.items.length)}
                        </div>
                      )
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

      {modalIndex !== null &&
        ownerDoc.body &&
        createPortal(
          <EventDetailModal
            events={filteredEvents}
            currentIndex={modalIndex}
            steamLanguage={steamLanguage}
            messages={messages}
            ownerDoc={ownerDoc}
            onSelectIndex={setModalIndex}
            onClose={() => setModalIndex(null)}
          />,
          ownerDoc.body
        )}
    </div>
  );
}
