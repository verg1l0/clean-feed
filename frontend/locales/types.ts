import type { EventCategory, FriendActivityCategory } from "../types";

export type UILocale =
  | "en-US"
  | "zh-CN"
  | "zh-TW"
  | "ru-RU"
  | "ja-JP"
  | "ko-KR"
  | "de-DE"
  | "fr-FR"
  | "es-ES"
  | "pt-BR";

export interface Messages {
  sectionTitle: string;
  friendsTabTitle: string;
  sectionBadge: (count: number, hasMore: boolean) => string;
  friendsCategories: Record<FriendActivityCategory, string>;
  friendsLoadingInitial: string;
  friendsLoadingOlder: string;
  friendsNoEvents: string;
  friendsNoGamesCards: string;
  friendsNoMatches: string;
  friendsNoMatchesRecent: string;
  friendsFilterUnavailable: string;
  friendsSearchOlder: string;
  friendsShowAll: string;
  searchPlaceholder: string;
  clearSearch: string;
  refresh: string;
  collapse: string;
  expand: string;
  allTime: string;
  last7Days: string;
  last30Days: string;
  last90Days: string;
  lastYear: string;
  yearOption: (year: number) => string;
  categories: Record<EventCategory, string>;
  loadingInitial: string;
  loadingMore: string;
  autoSearchingOlder: (loadedCount: number) => string;
  continueSearchOlder: (loadedCount: number) => string;
  noEvents: string;
  noFilterMatches: string;
  noFilterMatchesHint: (loadedCount: number) => string;
  resetFilters: string;
  errorTitle: string;
  retry: string;
  openInNewsHub: string;
  backToFeed: string;
  prevEvent: string;
  nextEvent: string;
  emptySnippet: string;
  endOfFeed: (count: number) => string;
  settingsEnableLabel: string;
  settingsEnableDesc: string;
  settingsHideFeaturedLabel: string;
  settingsHideFeaturedDesc: string;
  settingsShowFriendsTabLabel: string;
  settingsShowFriendsTabDesc: string;
  settingsDefaultFriendsCategoryLabel: string;
  settingsDefaultFriendsCategoryDesc: string;
  settingsDefaultFriendsRecommendedSuffix: string;
  settingsAutoConvertChineseLabel: string;
  settingsAutoConvertChineseDesc: string;
  settingsOpenModeLabel: string;
  settingsOpenModeDesc: string;
  openModeNative: string;
  openModeBuiltin: string;
  eventTypes: Record<number, string>;
  specialTagLabels: Record<string, string>;
  eventTypeFallback: string;
}
