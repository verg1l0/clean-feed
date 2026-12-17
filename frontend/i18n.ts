import type { EventCategory, FriendActivityCategory, OfficialEvent } from "./types";

export type UILocale = "zh-CN" | "zh-TW" | "en-US";

/**
 * Matches Valve's official PchLanguageToELanguage mapping in SteamUI.
 */
const STEAM_LANGUAGE_TO_ELANGUAGE: Record<string, number> = {
  english: 0,
  german: 1,
  french: 2,
  italian: 3,
  korean: 4,
  koreana: 4,
  spanish: 5,
  schinese: 6,
  tchinese: 7,
  russian: 8,
  thai: 9,
  japanese: 10,
  portuguese: 11,
  polish: 12,
  danish: 13,
  dutch: 14,
  finnish: 15,
  norwegian: 16,
  swedish: 17,
  hungarian: 18,
  czech: 19,
  romanian: 20,
  turkish: 21,
  brazilian: 22,
  bulgarian: 23,
  greek: 24,
  arabic: 25,
  ukrainian: 26,
  latam: 27,
  vietnamese: 28,
  sc_schinese: 29,
  indonesian: 30,
  malay: 31,
};

const STEAM_LANGUAGE_TO_BCP47: Record<string, string> = {
  english: "en-US",
  german: "de-DE",
  french: "fr-FR",
  italian: "it-IT",
  korean: "ko-KR",
  koreana: "ko-KR",
  spanish: "es-ES",
  schinese: "zh-CN",
  sc_schinese: "zh-CN",
  tchinese: "zh-TW",
  russian: "ru-RU",
  thai: "th-TH",
  japanese: "ja-JP",
  portuguese: "pt-PT",
  polish: "pl-PL",
  danish: "da-DK",
  dutch: "nl-NL",
  finnish: "fi-FI",
  norwegian: "nb-NO",
  swedish: "sv-SE",
  hungarian: "hu-HU",
  czech: "cs-CZ",
  romanian: "ro-RO",
  turkish: "tr-TR",
  brazilian: "pt-BR",
  bulgarian: "bg-BG",
  greek: "el-GR",
  arabic: "ar",
  ukrainian: "uk-UA",
  latam: "es-419",
  vietnamese: "vi-VN",
  indonesian: "id-ID",
  malay: "ms-MY",
};

export function resolveELanguage(steamLanguage: string): number {
  const key = steamLanguage.trim().toLowerCase();
  if (key in STEAM_LANGUAGE_TO_ELANGUAGE) {
    return STEAM_LANGUAGE_TO_ELANGUAGE[key];
  }
  if (key.startsWith("zh-tw") || key.startsWith("zh-hk") || key.startsWith("zh-hant")) {
    return 7;
  }
  if (key.startsWith("zh")) return 6;
  if (key.startsWith("ru")) return 8;
  if (key.startsWith("ja")) return 10;
  if (key.startsWith("ko")) return 4;
  if (key.startsWith("de")) return 1;
  if (key.startsWith("fr")) return 2;
  if (key.startsWith("es")) return 5;
  if (key.startsWith("pt-br")) return 22;
  if (key.startsWith("pt")) return 11;
  if (key.startsWith("it")) return 3;
  if (key.startsWith("pl")) return 12;
  if (key.startsWith("uk")) return 26;
  if (key.startsWith("tr")) return 21;
  if (key.startsWith("th")) return 9;
  if (key.startsWith("vi")) return 28;
  if (key.startsWith("id")) return 30;
  return 0;
}

/**
 * Returns prioritized Steam ELanguage fallback chain:
 * - Simplified Chinese: 6 -> 7 -> 0 (zh-CN -> zh-TW -> en)
 * - Steam China Chinese: 29 -> 6 -> 7 -> 0
 * - Traditional Chinese: 7 -> 6 -> 0 (zh-TW -> zh-CN -> en)
 * - English: 0
 * - Any other language X: X -> 0
 */
export function getELanguageFallbackChain(steamLanguage: string): number[] {
  const primary = resolveELanguage(steamLanguage);
  if (primary === 6) return [6, 7, 0];
  if (primary === 29) return [29, 6, 7, 0];
  if (primary === 7) return [7, 6, 0];
  if (primary === 0) return [0];
  return [primary, 0];
}

export function buildSteamLangListParam(steamLanguage: string): string {
  return getELanguageFallbackChain(steamLanguage).join("_");
}

export function resolveUILocale(steamLanguage: string): UILocale {
  const elang = resolveELanguage(steamLanguage);
  if (elang === 6 || elang === 29) return "zh-CN";
  if (elang === 7) return "zh-TW";
  return "en-US";
}

export function resolveDateLocale(steamLanguage: string): string {
  const key = steamLanguage.trim().toLowerCase();
  if (key in STEAM_LANGUAGE_TO_BCP47) {
    return STEAM_LANGUAGE_TO_BCP47[key];
  }
  return resolveUILocale(steamLanguage);
}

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
  loadMore: string;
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

const ZH_CN: Messages = {
  sectionTitle: "官方动态",
  friendsTabTitle: "好友动态",
  sectionBadge: (count, hasMore) => `${count}${hasMore ? "+" : ""} 条`,
  friendsCategories: {
    all: "全部",
    achievements: "成就",
    media: "截图与视频",
    reviews_status: "评测与状态",
    games_cards: "游戏与卡牌",
  },
  friendsLoadingInitial: "正在加载好友动态…",
  friendsLoadingOlder: "正在查找更早的好友动态…",
  friendsNoEvents: "已加载的记录中暂时没有好友动态。",
  friendsNoGamesCards: "暂无入库、游玩或卡牌记录，可点击上方分类查看成就、截图或评测。",
  friendsNoMatches: "当前分类下暂时没有好友动态，可切换其他分类查看。",
  friendsNoMatchesRecent: "近期记录中暂无此分类动态，可继续往更早查找或切换其他分类。",
  friendsSearchOlder: "查找更早记录",
  friendsShowAll: "查看全部",
  searchPlaceholder: "搜索标题或正文关键词…",
  clearSearch: "清空搜索",
  refresh: "刷新",
  collapse: "收起",
  expand: "展开",
  allTime: "全部时间",
  last7Days: "近 7 天",
  last30Days: "近 30 天",
  last90Days: "近 3 个月",
  lastYear: "近 1 年",
  yearOption: (year) => `${year} 年`,
  categories: {
    all: "全部",
    major: "重大更新",
    update: "常规更新",
    news: "新闻公告",
    event: "游戏活动",
    promo: "折扣与直播",
  },
  loadingInitial: "正在加载官方动态…",
  loadingMore: "正在加载更早动态…",
  autoSearchingOlder: (loadedCount) => `正在往更早记录中查找（已查 ${loadedCount} 条）…`,
  loadMore: "加载更早动态",
  continueSearchOlder: (loadedCount) => `继续往更早记录查找（已查 ${loadedCount} 条）`,
  noEvents: "这款游戏暂时没有官方动态。",
  noFilterMatches: "当前条件下没有找到匹配的官方动态。",
  noFilterMatchesHint: (loadedCount) =>
    `已检查最近的 ${loadedCount} 条官方动态，可以继续往更早记录查找或重置条件。`,
  resetFilters: "重置筛选",
  errorTitle: "官方动态加载失败",
  retry: "重试",
  openInNewsHub: "在 Steam 新闻中心打开",
  backToFeed: "返回列表",
  prevEvent: "上一条",
  nextEvent: "下一条",
  emptySnippet: "点击查看完整官方公告详情。",
  endOfFeed: (count) => `已显示全部 ${count} 条官方动态`,
  settingsEnableLabel: "启用 Clean Feed",
  settingsEnableDesc: "在 Steam 游戏详情页将官方公告与好友动态分流显示，并提供搜索、分类与时间筛选。",
  settingsHideFeaturedLabel: "隐藏顶部「精选」大卡",
  settingsHideFeaturedDesc: "同时隐藏游戏详情页动态区上方的 Steam 原生精选活动大卡。",
  settingsShowFriendsTabLabel: "显示「好友动态」标签页",
  settingsShowFriendsTabDesc: "在动态栏顶部提供「官方动态 / 好友动态」切换入口，自动剔除重复的官方公告并支持按类型筛选；关闭则仅显示纯官方动态。",
  settingsDefaultFriendsCategoryLabel: "好友动态默认分类",
  settingsDefaultFriendsCategoryDesc: "切入「好友动态」时默认展示的分类。默认「游戏与卡牌」可避免误触时被好友截图、评测或剧情成就剧透。",
  settingsDefaultFriendsRecommendedSuffix: "（防剧透推荐）",
  settingsAutoConvertChineseLabel: "繁简中文自动转换",
  settingsAutoConvertChineseDesc: "当厂商只提供繁体中文公告时，自动按词组转为简体中文显示与搜索（保留原有用词，不改动游戏专有名词）。",
  settingsOpenModeLabel: "详情打开方式",
  settingsOpenModeDesc: "两种方式都不会离开 Steam「库」页面，关闭即可原地返回当前列表位置。",
  openModeNative: "Steam 库原生详情浮层（推荐）",
  openModeBuiltin: "插件内置阅读浮层（支持按筛选结果上下翻篇）",
  eventTypes: {
    1: "其他活动",
    2: "游戏活动",
    3: "聚会活动",
    4: "见面会",
    5: "特别策划",
    6: "音乐和艺术活动",
    7: "体育活动",
    8: "直播活动",
    9: "聊天",
    10: "发行游戏",
    11: "实况直播 / 直播",
    12: "小型更新/补丁说明",
    13: "定期更新",
    14: "重大更新",
    15: "发行 DLC",
    16: "即将推出",
    17: "电竞赛事直播",
    18: "开发者直播",
    19: "著名直播",
    20: "游戏折扣",
    21: "物品或 DLC 折扣",
    22: "经验值提升",
    23: "战利品活动",
    24: "福利活动",
    25: "挑战活动",
    26: "竞赛",
    27: "线下活动",
    28: "新闻",
    29: "发行测试版",
    30: "游戏内更新",
    31: "免费试玩",
    32: "季/通行证",
    33: "季更新",
    34: "交叉促销",
    35: "游戏内活动",
    36: "创作者主页",
  },
  specialTagLabels: {
    steam_award_nomination_request: "Steam 大奖提名请求",
    steam_award_vote_request: "Steam 大奖投票请求",
  },
  eventTypeFallback: "官方公告",
};

const ZH_TW: Messages = {
  sectionTitle: "官方動態",
  friendsTabTitle: "好友動態",
  sectionBadge: (count, hasMore) => `${count}${hasMore ? "+" : ""} 則`,
  friendsCategories: {
    all: "全部",
    achievements: "成就",
    media: "螢幕擷圖與影片",
    reviews_status: "評論與狀態",
    games_cards: "遊戲與卡片",
  },
  friendsLoadingInitial: "正在載入好友動態…",
  friendsLoadingOlder: "正在尋找更早的好友動態…",
  friendsNoEvents: "已載入的紀錄中目前沒有好友動態。",
  friendsNoGamesCards: "目前沒有入庫、遊玩或卡片紀錄，可點擊上方分類檢視成就、螢幕擷圖或評論。",
  friendsNoMatches: "目前分類下沒有好友動態，可切換其他分類檢視。",
  friendsNoMatchesRecent: "近期紀錄中目前沒有此分類動態，可繼續往更早尋找或切換其他分類。",
  friendsSearchOlder: "尋找更早紀錄",
  friendsShowAll: "檢視全部",
  searchPlaceholder: "搜尋標題或內文關鍵字…",
  clearSearch: "清除搜尋",
  refresh: "重新整理",
  collapse: "收合",
  expand: "展開",
  allTime: "所有時間",
  last7Days: "近 7 天",
  last30Days: "近 30 天",
  last90Days: "近 3 個月",
  lastYear: "近 1 年",
  yearOption: (year) => `${year} 年`,
  categories: {
    all: "全部",
    major: "重大更新",
    update: "一般更新",
    news: "新聞公告",
    event: "遊戲活動",
    promo: "折扣與直播",
  },
  loadingInitial: "正在載入官方動態…",
  loadingMore: "正在載入更早動態…",
  autoSearchingOlder: (loadedCount) => `正在往更早紀錄中尋找（已查 ${loadedCount} 則）…`,
  loadMore: "載入更早動態",
  continueSearchOlder: (loadedCount) => `繼續往更早紀錄尋找（已查 ${loadedCount} 則）`,
  noEvents: "這款遊戲目前沒有官方動態。",
  noFilterMatches: "目前條件下沒有符合的官方動態。",
  noFilterMatchesHint: (loadedCount) =>
    `已檢查最近的 ${loadedCount} 則官方動態，可繼續往更早紀錄尋找或重設條件。`,
  resetFilters: "重設篩選",
  errorTitle: "官方動態載入失敗",
  retry: "重試",
  openInNewsHub: "在 Steam 新聞中心開啟",
  backToFeed: "返回列表",
  prevEvent: "上一則",
  nextEvent: "下一則",
  emptySnippet: "點擊檢視完整官方公告內容。",
  endOfFeed: (count) => `已顯示全部 ${count} 則官方動態`,
  settingsEnableLabel: "啟用 Clean Feed",
  settingsEnableDesc: "在 Steam 遊戲詳細頁面將官方公告與好友動態分流顯示，並提供搜尋、分類與時間篩選。",
  settingsHideFeaturedLabel: "隱藏頂部「精選」大卡",
  settingsHideFeaturedDesc: "同時隱藏遊戲詳細頁面動態區上方的 Steam 原生精選活動大卡。",
  settingsShowFriendsTabLabel: "顯示「好友動態」分頁",
  settingsShowFriendsTabDesc: "在動態欄頂部提供「官方動態 / 好友動態」切換入口，自動隱藏重複的官方公告並支援分類篩選；關閉則僅顯示純官方動態。",
  settingsDefaultFriendsCategoryLabel: "好友動態預設分類",
  settingsDefaultFriendsCategoryDesc: "切入「好友動態」時預設顯示的分類。預設「遊戲與卡片」可避免誤觸時被好友螢幕擷圖、評論或劇情成就劇透。",
  settingsDefaultFriendsRecommendedSuffix: "（防劇透推薦）",
  settingsAutoConvertChineseLabel: "繁簡中文自動轉換",
  settingsAutoConvertChineseDesc: "當廠商僅提供簡體中文公告時，自動依詞組轉為繁體中文顯示與搜尋（保留原有用詞，不改動遊戲專有名詞）。",
  settingsOpenModeLabel: "公告檢視方式",
  settingsOpenModeDesc: "兩種方式皆停留在 Steam「收藏庫」頁面，關閉即可回到原本捲動位置。",
  openModeNative: "Steam 收藏庫原生浮層（推薦）",
  openModeBuiltin: "外掛內建閱讀浮層（支援依篩選結果上下切換）",
  eventTypes: {
    1: "其它活動",
    2: "遊戲活動",
    3: "聚會活動",
    4: "見面會",
    5: "特殊企劃",
    6: "音樂與藝術活動",
    7: "競技活動",
    8: "現場活動",
    9: "聊天",
    10: "遊戲發行",
    11: "實況直播",
    12: "小型更新 / 更新註記",
    13: "定期更新",
    14: "重大更新",
    15: "DLC 發行",
    16: "即將發行",
    17: "電競賽事實況直播",
    18: "開發者實況直播",
    19: "知名實況直播",
    20: "遊戲折扣",
    21: "物品或 DLC 折扣",
    22: "經驗值加成",
    23: "戰利品活動",
    24: "福利活動",
    25: "挑戰活動",
    26: "競賽",
    27: "線下活動",
    28: "新聞",
    29: "測試版發行",
    30: "遊戲內更新",
    31: "免費試玩",
    32: "季度 / 通行證",
    33: "季度更新",
    34: "跨產品促銷",
    35: "遊戲內活動",
    36: "製作者首頁",
  },
  specialTagLabels: {
    steam_award_nomination_request: "Steam 大獎提名申請",
    steam_award_vote_request: "Steam 大獎投票申請",
  },
  eventTypeFallback: "官方公告",
};

const EN_US: Messages = {
  sectionTitle: "Official Activity",
  friendsTabTitle: "Friends",
  sectionBadge: (count, hasMore) => `${count}${hasMore ? "+" : ""}`,
  friendsCategories: {
    all: "All",
    achievements: "Achievements",
    media: "Screenshots & Videos",
    reviews_status: "Reviews & Status",
    games_cards: "Games & Cards",
  },
  friendsLoadingInitial: "Loading friend activity…",
  friendsLoadingOlder: "Searching older friend activity…",
  friendsNoEvents: "No friend activity in the loaded history yet.",
  friendsNoGamesCards: "No library, first-play, or card activity yet. Pick a category above to view achievements, screenshots, or reviews.",
  friendsNoMatches: "No friend activity in this category yet.",
  friendsNoMatchesRecent: "No matching friend activity in recent history. Search older activity or switch categories.",
  friendsSearchOlder: "Search older activity",
  friendsShowAll: "Show all",
  searchPlaceholder: "Search titles or patch notes…",
  clearSearch: "Clear search",
  refresh: "Refresh",
  collapse: "Collapse",
  expand: "Expand",
  allTime: "All time",
  last7Days: "Last 7 days",
  last30Days: "Last 30 days",
  last90Days: "Last 3 months",
  lastYear: "Last year",
  yearOption: (year) => `${year}`,
  categories: {
    all: "All",
    major: "Major Updates",
    update: "Regular Updates",
    news: "News",
    event: "Events",
    promo: "Sales & Streams",
  },
  loadingInitial: "Loading official activity…",
  loadingMore: "Loading older activity…",
  autoSearchingOlder: (loadedCount) => `Searching older history (${loadedCount} checked)…`,
  loadMore: "Load older activity",
  continueSearchOlder: (loadedCount) => `Keep searching older posts (${loadedCount} checked)`,
  noEvents: "No official announcements found for this game.",
  noFilterMatches: "No official activity matches the current filters.",
  noFilterMatchesHint: (loadedCount) =>
    `Checked the latest ${loadedCount} posts. Search older history or reset filters.`,
  resetFilters: "Reset filters",
  errorTitle: "Failed to load official activity",
  retry: "Retry",
  openInNewsHub: "Open in Steam News Hub",
  backToFeed: "Back to list",
  prevEvent: "Previous",
  nextEvent: "Next",
  emptySnippet: "Click to read the full official announcement.",
  endOfFeed: (count) => `Showing all ${count} official posts`,
  settingsEnableLabel: "Enable Clean Feed",
  settingsEnableDesc: "Split Steam's mixed game activity feed into searchable Official Activity and categorized Friends tabs.",
  settingsHideFeaturedLabel: "Hide Featured highlight tile",
  settingsHideFeaturedDesc: "Also hide Steam's large Featured event banner above the activity feed.",
  settingsShowFriendsTabLabel: "Show Friends Activity tab",
  settingsShowFriendsTabDesc: "Add an Official / Friends switcher in the feed header with duplicate official posts hidden and category filters; turn off for an official-only view.",
  settingsDefaultFriendsCategoryLabel: "Default Friends tab category",
  settingsDefaultFriendsCategoryDesc: "Category shown when switching to the Friends tab. Defaults to Games & Cards to help avoid accidental spoilers from screenshots, reviews, or achievements.",
  settingsDefaultFriendsRecommendedSuffix: " (Spoiler-safe)",
  settingsAutoConvertChineseLabel: "Auto-convert Chinese scripts",
  settingsAutoConvertChineseDesc: "Automatically convert between Traditional and Simplified Chinese when only the other Chinese script is published.",
  settingsOpenModeLabel: "Event detail viewer",
  settingsOpenModeDesc: "Both modes stay inside the Steam Library and return you to the exact scroll & filter state.",
  openModeNative: "Steam native in-Library overlay (Recommended)",
  openModeBuiltin: "Built-in reader overlay (Prev/Next within filtered list)",
  eventTypes: {
    1: "Other Event",
    2: "Game Event",
    3: "Party",
    4: "Meeting",
    5: "Special Cause",
    6: "Music & Arts",
    7: "Sports",
    8: "Broadcast Event",
    9: "Chat",
    10: "Game Release",
    11: "Live-Stream / Broadcast",
    12: "Small Update / Patch Notes",
    13: "Regular Update",
    14: "Major Update",
    15: "DLC Release",
    16: "Future Release",
    17: "ESport Broadcast",
    18: "Dev Stream",
    19: "Famous Stream",
    20: "Game Sales",
    21: "In-Game Item Sales",
    22: "Bonus XP",
    23: "Loot Event",
    24: "Perks Event",
    25: "Challenge",
    26: "Contest",
    27: "IRL Event",
    28: "News",
    29: "Beta Release",
    30: "In-Game Content",
    31: "Free Trial",
    32: "Season / Pass",
    33: "Season Update",
    34: "Cross Promotion",
    35: "In-Game Event",
    36: "Creator Home",
  },
  specialTagLabels: {
    steam_award_nomination_request: "Steam Awards Nomination",
    steam_award_vote_request: "Steam Awards Voting",
  },
  eventTypeFallback: "Announcement",
};

export function getMessages(steamLanguage: string): Messages {
  const locale = resolveUILocale(steamLanguage);
  if (locale === "zh-CN") return ZH_CN;
  if (locale === "zh-TW") return ZH_TW;
  return EN_US;
}

export function getEventDisplayLabel(event: OfficialEvent, messages: Messages): string {
  for (const tag of event.tags) {
    if (messages.specialTagLabels[tag]) {
      return messages.specialTagLabels[tag];
    }
  }
  return messages.eventTypes[event.eventType] || event.feedLabel || messages.eventTypeFallback;
}

export function formatEventDate(unixSeconds: number, steamLanguage: string): string {
  if (!unixSeconds) return "";
  const locale = resolveDateLocale(steamLanguage);
  try {
    return new Date(unixSeconds * 1000).toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}
