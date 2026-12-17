import type { FeedFilterState } from "../types";

export const MAX_CONSECUTIVE_EMPTY_PAGES = 3;
export const MAX_AUTO_BURST_PAGES = 5;

export interface AutoLoadCounters {
  burstPages: number;
  consecutiveEmptyPages: number;
}

export interface AutoLoadInput {
  collapsed: boolean;
  hasMore: boolean;
  loading: boolean;
  hasError: boolean;
  loadedCount: number;
  filter: FeedFilterState;
  oldestPostTime: number | null;
  timeCutoffSeconds: number | null;
  sentinelNearViewport: boolean;
  counters: AutoLoadCounters;
}

export type AutoLoadDecision =
  | { action: "fetch" }
  | { action: "pause-budget" }
  | { action: "idle"; resetCounters: boolean };

export function isAnyFilterActive(filter: FeedFilterState): boolean {
  return (
    filter.query.trim() !== "" ||
    filter.category !== "all" ||
    filter.timeRange !== "all"
  );
}

/**
 * Single unified decision function for ALL loading scenarios:
 * unfiltered browsing, category-only, keyword search, time range, and any combination.
 */
export function evaluateAutoLoad(input: AutoLoadInput): AutoLoadDecision {
  if (
    input.collapsed ||
    !input.hasMore ||
    input.loading ||
    input.hasError ||
    input.loadedCount === 0
  ) {
    return { action: "idle", resetCounters: false };
  }

  const needsTimeCoverage =
    input.timeCutoffSeconds !== null &&
    input.oldestPostTime !== null &&
    input.oldestPostTime > input.timeCutoffSeconds;

  const wantsMore = needsTimeCoverage || input.sentinelNearViewport;
  if (!wantsMore) {
    return { action: "idle", resetCounters: true };
  }

  const filtered = isAnyFilterActive(input.filter);
  if (!filtered) {
    // Unfiltered feed: allow up to 2 pages per burst in case a sparse page does not push sentinel off-screen.
    if (input.counters.burstPages >= 2) {
      return { action: "idle", resetCounters: false };
    }
    return { action: "fetch" };
  }

  if (
    input.counters.consecutiveEmptyPages >= MAX_CONSECUTIVE_EMPTY_PAGES ||
    input.counters.burstPages >= MAX_AUTO_BURST_PAGES
  ) {
    return { action: "pause-budget" };
  }

  return { action: "fetch" };
}

export function advanceCountersAfterPage(
  counters: AutoLoadCounters,
  beforeMatches: number,
  afterMatches: number
): AutoLoadCounters {
  return {
    burstPages: counters.burstPages + 1,
    consecutiveEmptyPages:
      afterMatches > beforeMatches ? 0 : counters.consecutiveEmptyPages + 1,
  };
}
