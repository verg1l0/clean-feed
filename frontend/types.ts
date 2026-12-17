export type FeedTab = "official" | "friends";

export type EventCategory = "all" | "major" | "update" | "news" | "event" | "promo";

export type FriendActivityCategory =
  | "all"
  | "achievements"
  | "media"
  | "reviews_status"
  | "games_cards";

export type TimeRangeFilter =
  | "all"
  | "7d"
  | "30d"
  | "90d"
  | "365d"
  | `year:${number}`;

export type DetailOpenMode = "native-modal" | "builtin-modal";

export interface PluginSettings {
  enabled: boolean;
  hideFeaturedTile: boolean;
  showFriendsTab: boolean;
  defaultFriendsCategory: FriendActivityCategory;
  autoConvertChinese: boolean;
  openMode: DetailOpenMode;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  enabled: true,
  hideFeaturedTile: true,
  showFriendsTab: true,
  defaultFriendsCategory: "games_cards",
  autoConvertChinese: true,
  openMode: "native-modal",
};

export interface OfficialEvent {
  gid: string;
  announcementGid: string;
  clanSteamId: string;
  clanAccountId: string;
  appid: number;
  eventType: number;
  category: Exclude<EventCategory, "all">;
  tags: string[];
  buildId: string;
  bodyLanguage: number;
  originalEventName: string;
  title: string;
  postTime: number; // Unix seconds
  bodyRaw: string;
  plainBody: string;
  snippet: string;
  searchText: string;
  imageUrl: string;
  feedLabel: string;
  rawData?: unknown;
}

export interface FeedFilterState {
  query: string;
  category: EventCategory;
  timeRange: TimeRangeFilter;
  collapsed: boolean;
}

export const DEFAULT_FILTER_STATE: FeedFilterState = {
  query: "",
  category: "all",
  timeRange: "all",
  collapsed: false,
};

export interface AppFeedCache {
  appid: number;
  items: OfficialEvent[];
  seenGids: Set<string>;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  fetchedAt: number;
  filter: FeedFilterState;
}

export interface SteamNavigator {
  App?: (
    appid: number,
    options?: {
      strCollectionId?: string;
      gidPartnerEvent?: string;
    },
    navOptions?: Record<string, unknown>
  ) => void;
}

export interface SteamWindowLike {
  BrowserWindow?: Window;
  m_popup?: {
    window?: Window;
    document?: Document;
  };
  document?: Document;
  window?: Window;
  IsMainDesktopWindow?: () => boolean;
  IsGamepadUIOverlayWindow?: () => boolean;
}
