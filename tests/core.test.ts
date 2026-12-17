import { describe, expect, test } from "bun:test";
import {
  advanceCountersAfterPage,
  evaluateAutoLoad,
  MAX_AUTO_BURST_PAGES,
  MAX_CONSECUTIVE_EMPTY_PAGES,
} from "../frontend/steam/autoLoadPolicy";
import {
  buildSteamLangListParam,
  getMessages,
  isChineseUILocale,
  LOCALES,
  resolveUILocale,
  SUPPORTED_UI_LOCALES,
} from "../frontend/i18n";
import {
  convertChinesePlainText,
  convertSteamBbcodeChinese,
  resolveChineseConvertDirection,
} from "../frontend/steam/chineseConvert";
import {
  buildContextualSnippet,
  classifyEvent,
  clearAllFeedCache,
  getOrCreateAppCache,
  matchesSearchQuery,
  matchesTimeRange,
} from "../frontend/steam/eventsApi";
import { sanitizeSettings } from "../frontend/settings";
import {
  resolveCurrentFiber,
  type ReactFiberNode,
} from "../frontend/steam/fiberAnchor";
import {
  classifyFriendEvent,
  evaluateFriendsInitialLoad,
  fetchOlderStoreActivity,
  findDaysDisplayControllerFromAncestors,
  FRIEND_ACTIVITY_CATEGORIES,
  isFriendHistoryPastAgeLimit,
  MAX_FRIENDS_AUTO_AGE_SECONDS,
  MAX_FRIENDS_INITIAL_FETCHES,
  MAX_FRIENDS_PURE_OFFICIAL_FETCHES,
  readNativeFriendsMetaFromStore,
  runWithFastFriendsDetails,
  shouldRevealNativeFriendsFeed,
  STEAM_USER_NEWS_TYPE,
  waitForStoreActivityReady,
  type SteamAppActivityStoreLike,
} from "../frontend/steam/friendsActivity";
import type { OfficialEvent } from "../frontend/types";

describe("event classification & misclassification correction", () => {
  test("maps Steam official event types into the 5 categories", () => {
    expect(classifyEvent(14, [], "", "Major Expansion")).toBe("major");
    expect(classifyEvent(13, [], "", "Regular Update")).toBe("major");
    expect(classifyEvent(29, [], "", "Public Beta")).toBe("major");
    expect(classifyEvent(15, [], "", "New DLC")).toBe("major");
    expect(classifyEvent(12, [], "", "Hotfix")).toBe("update");
    expect(classifyEvent(30, [], "", "In-Game Balance")).toBe("update");
    expect(classifyEvent(28, [], "", "Developer Diary #12")).toBe("news");
    expect(classifyEvent(35, [], "", "Autumn Festival")).toBe("event");
    expect(classifyEvent(20, [], "", "Weekend Deal")).toBe("promo");
    expect(classifyEvent(11, [], "", "Developer Stream")).toBe("promo");
  });

  test("silently rescues patch notes misfiled under News (28) or Other (1)", () => {
    expect(classifyEvent(28, ["patchnotes"], "", "General Post")).toBe("update");
    expect(classifyEvent(28, [], "16890421", "General Post")).toBe("update");
    expect(
      classifyEvent(28, [], "", "Assassin’s Creed Black Flag Resynced 1.0.9 - Release Notes")
    ).toBe("update");
    expect(classifyEvent(28, [], "", "Title Update 1.0.9 Now Live")).toBe("update");
    expect(classifyEvent(28, [], "", "Hotfix #4 - Crash fixes")).toBe("update");
    expect(classifyEvent(1, [], "", "v1.4.2 补丁说明")).toBe("update");
    expect(classifyEvent(28, [], "", "1.0.9 发行说明")).toBe("update");
    expect(classifyEvent(28, [], "", "1.0.9 版本說明")).toBe("update");
  });
});

describe("multilingual fallback & UI locale", () => {
  test("builds expected Steam lang_list fallback chains", () => {
    expect(buildSteamLangListParam("schinese")).toBe("6_7_0");
    expect(buildSteamLangListParam("tchinese")).toBe("7_6_0");
    expect(buildSteamLangListParam("sc_schinese")).toBe("29_6_7_0");
    expect(buildSteamLangListParam("russian")).toBe("8_0");
    expect(buildSteamLangListParam("japanese")).toBe("10_0");
    expect(buildSteamLangListParam("english")).toBe("0");
  });

  test("resolves all 10 built-in UI locales and falls back to en-US for others", () => {
    expect(resolveUILocale("schinese")).toBe("zh-CN");
    expect(resolveUILocale("sc_schinese")).toBe("zh-CN");
    expect(resolveUILocale("tchinese")).toBe("zh-TW");
    expect(resolveUILocale("russian")).toBe("ru-RU");
    expect(resolveUILocale("japanese")).toBe("ja-JP");
    expect(resolveUILocale("koreana")).toBe("ko-KR");
    expect(resolveUILocale("korean")).toBe("ko-KR");
    expect(resolveUILocale("german")).toBe("de-DE");
    expect(resolveUILocale("french")).toBe("fr-FR");
    expect(resolveUILocale("spanish")).toBe("es-ES");
    expect(resolveUILocale("latam")).toBe("es-ES");
    expect(resolveUILocale("brazilian")).toBe("pt-BR");
    expect(resolveUILocale("portuguese")).toBe("pt-BR");
    expect(resolveUILocale("english")).toBe("en-US");
    expect(resolveUILocale("polish")).toBe("en-US");
    expect(resolveUILocale("thai")).toBe("en-US");
    expect(getMessages("tchinese").sectionTitle).toBe("官方動態");
    expect(getMessages("russian").friendsTabTitle).toBe("Друзья");
    expect(getMessages("japanese").friendsTabTitle).toBe("フレンド");
    expect(getMessages("polish").sectionTitle).toBe("Official Activity");
    expect(isChineseUILocale("schinese")).toBe(true);
    expect(isChineseUILocale("sc_schinese")).toBe(true);
    expect(isChineseUILocale("tchinese")).toBe(true);
    expect(isChineseUILocale("english")).toBe(false);
    expect(isChineseUILocale("russian")).toBe(false);
    expect(isChineseUILocale("japanese")).toBe(false);
    expect(isChineseUILocale("german")).toBe(false);
  });

  test("all 10 built-in locales define complete non-empty UI strings and all 36 event types", () => {
    expect(SUPPORTED_UI_LOCALES).toHaveLength(10);
    for (const locale of SUPPORTED_UI_LOCALES) {
      const msg = LOCALES[locale];
      expect(msg.sectionTitle.trim().length).toBeGreaterThan(0);
      expect(msg.friendsTabTitle.trim().length).toBeGreaterThan(0);
      expect(msg.sectionBadge(12, true)).toContain("12+");
      expect(msg.sectionBadge(12, false)).toContain("12");
      expect(msg.yearOption(2026)).toContain("2026");
      expect(msg.autoSearchingOlder(40)).toContain("40");
      expect(msg.continueSearchOlder(40)).toContain("40");
      expect(msg.noFilterMatchesHint(40)).toContain("40");
      expect(msg.endOfFeed(15)).toContain("15");
      expect(msg.friendsSearchOlder.trim().length).toBeGreaterThan(0);
      expect(msg.friendsNoMatchesRecent.trim().length).toBeGreaterThan(0);
      expect(msg.friendsFilterUnavailable.trim().length).toBeGreaterThan(0);
      for (const cat of FRIEND_ACTIVITY_CATEGORIES) {
        expect(msg.friendsCategories[cat].trim().length).toBeGreaterThan(0);
      }
      for (let typeId = 1; typeId <= 36; typeId += 1) {
        expect((msg.eventTypes[typeId] ?? "").trim().length).toBeGreaterThan(0);
      }
      expect(msg.specialTagLabels.steam_award_nomination_request.trim().length).toBeGreaterThan(0);
      expect(msg.specialTagLabels.steam_award_vote_request.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("OpenCC Chinese conversion & BBCode protection", () => {
  test("triggers only for cross-Chinese fallback pairs", () => {
    expect(resolveChineseConvertDirection(6, 7)).toBe("tw2cn");
    expect(resolveChineseConvertDirection(7, 6)).toBe("cn2tw");
    expect(resolveChineseConvertDirection(6, 6)).toBeNull();
    expect(resolveChineseConvertDirection(6, 0)).toBeNull();
    expect(resolveChineseConvertDirection(8, 7)).toBeNull();
  });

  test("converts characters/phrases accurately without regional term substitution", () => {
    expect(convertChinesePlainText("9.0.6版更新說明", "tw2cn")).toBe("9.0.6版更新说明");
    expect(
      convertChinesePlainText(
        "巴詩瓦和萊彌亞吸血鬼領主在推動攻城器械時，將無法再使用傳送技能。",
        "tw2cn"
      )
    ).toBe("巴诗瓦和莱弥亚吸血鬼领主在推动攻城器械时，将无法再使用传送技能。");
    expect(convertChinesePlainText("伺服器記憶體與滑鼠設定", "tw2cn")).toBe(
      "伺服器记忆体与滑鼠设定"
    );
    expect(convertChinesePlainText("9.0.6版更新说明：修复传送技能问题", "cn2tw")).toBe(
      "9.0.6版更新說明：修復傳送技能問題"
    );
  });

  test("preserves BBCode tags, Steam clan image tokens, and URLs", () => {
    const input =
      "[h2]一般變更[/h2]\n[img]{STEAM_CLAN_IMAGE}/12345/說明_圖.png[/img]\n[url=https://store.steampowered.com/app/1142710/資訊]檢視完整內容[/url]\n詳見 https://example.com/遊戲";
    const expected =
      "[h2]一般变更[/h2]\n[img]{STEAM_CLAN_IMAGE}/12345/說明_圖.png[/img]\n[url=https://store.steampowered.com/app/1142710/資訊]检视完整内容[/url]\n详见 https://example.com/遊戲";
    expect(convertSteamBbcodeChinese(input, "tw2cn")).toBe(expected);
  });
});

describe("search, time range, and LRU cache", () => {
  const sampleEvent: OfficialEvent = {
    gid: "100000001",
    announcementGid: "200000001",
    clanSteamId: "103582791433980119",
    clanAccountId: "44795648",
    appid: 1142710,
    eventType: 12,
    category: "update",
    tags: [],
    buildId: "",
    bodyLanguage: 6,
    originalEventName: "Update 1.4.2",
    title: "Update 1.4.2",
    postTime: Math.floor(new Date(2026, 5, 15).getTime() / 1000),
    bodyRaw: "",
    plainBody: "A".repeat(140) + " 修复了多人模式下的帧率卡顿问题 " + "B".repeat(120),
    snippet: "A".repeat(140),
    searchText:
      "update 1.4.2\n" + "a".repeat(140) + " 修复了多人模式下的帧率卡顿问题 " + "b".repeat(120),
    imageUrl: "",
    feedLabel: "",
  };

  test("supports NFKC normalization, multi-term AND search, and contextual snippets", () => {
    expect(matchesSearchQuery(sampleEvent, "１．４ 帧率")).toBe(true);
    expect(matchesSearchQuery(sampleEvent, "1.4 不存在")).toBe(false);

    const snippet = buildContextualSnippet(sampleEvent, "帧率");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.includes("帧率")).toBe(true);
  });

  test("filters by relative time range and specific year", () => {
    const nowMs = new Date(2026, 5, 20).getTime();
    expect(matchesTimeRange(sampleEvent.postTime, "7d", nowMs)).toBe(true);
    expect(matchesTimeRange(sampleEvent.postTime, "year:2026", nowMs)).toBe(true);
    expect(matchesTimeRange(sampleEvent.postTime, "year:2025", nowMs)).toBe(false);
  });

  test("evicts oldest cached apps beyond the LRU limit", () => {
    clearAllFeedCache();
    for (let id = 1; id <= 25; id += 1) {
      const entry = getOrCreateAppCache(id);
      entry.fetchedAt = id;
    }
    // App 1 should have been evicted (fetchedAt reset to 0 on re-creation),
    // while recent App 25 remains cached.
    expect(getOrCreateAppCache(25).fetchedAt).toBe(25);
    expect(getOrCreateAppCache(1).fetchedAt).toBe(0);
    clearAllFeedCache();
  });
});

describe("unified auto-load state machine", () => {
  const baseFilter = {
    query: "",
    category: "all" as const,
    timeRange: "all" as const,
    collapsed: false,
  };

  test("fetches for keyword + category regardless of match count when sentinel is visible", () => {
    const decision = evaluateAutoLoad({
      collapsed: false,
      hasMore: true,
      loading: false,
      hasError: false,
      loadedCount: 60,
      filter: { ...baseFilter, query: "patch", category: "major" },
      oldestPostTime: 1700000000,
      timeCutoffSeconds: null,
      sentinelNearViewport: true,
      counters: { burstPages: 0, consecutiveEmptyPages: 0 },
    });
    expect(decision).toEqual({ action: "fetch" });
  });

  test("idles and resets counters once newly rendered cards push sentinel out of viewport", () => {
    const decision = evaluateAutoLoad({
      collapsed: false,
      hasMore: true,
      loading: false,
      hasError: false,
      loadedCount: 120,
      filter: { ...baseFilter, query: "patch", category: "major" },
      oldestPostTime: 1700000000,
      timeCutoffSeconds: null,
      sentinelNearViewport: false,
      counters: { burstPages: 2, consecutiveEmptyPages: 1 },
    });
    expect(decision).toEqual({ action: "idle", resetCounters: true });
  });

  test("continues fetching for time range even if sentinel is below viewport until cutoff is covered", () => {
    const decision = evaluateAutoLoad({
      collapsed: false,
      hasMore: true,
      loading: false,
      hasError: false,
      loadedCount: 60,
      filter: { ...baseFilter, query: "patch", category: "update", timeRange: "365d" },
      oldestPostTime: 1750000000,
      timeCutoffSeconds: 1720000000,
      sentinelNearViewport: false,
      counters: { burstPages: 1, consecutiveEmptyPages: 0 },
    });
    expect(decision).toEqual({ action: "fetch" });
  });

  test("pauses with budget limit after consecutive empty pages or burst cap under active filters", () => {
    const emptyPause = evaluateAutoLoad({
      collapsed: false,
      hasMore: true,
      loading: false,
      hasError: false,
      loadedCount: 240,
      filter: { ...baseFilter, query: "nonexistent", category: "promo" },
      oldestPostTime: 1700000000,
      timeCutoffSeconds: null,
      sentinelNearViewport: true,
      counters: { burstPages: 3, consecutiveEmptyPages: MAX_CONSECUTIVE_EMPTY_PAGES },
    });
    expect(emptyPause).toEqual({ action: "pause-budget" });

    const burstPause = evaluateAutoLoad({
      collapsed: false,
      hasMore: true,
      loading: false,
      hasError: false,
      loadedCount: 360,
      filter: { ...baseFilter, category: "major" },
      oldestPostTime: 1700000000,
      timeCutoffSeconds: null,
      sentinelNearViewport: true,
      counters: { burstPages: MAX_AUTO_BURST_PAGES, consecutiveEmptyPages: 0 },
    });
    expect(burstPause).toEqual({ action: "pause-budget" });
  });

  test("resets consecutive empty counter when a page yields new matches", () => {
    const afterEmpty = advanceCountersAfterPage({ burstPages: 0, consecutiveEmptyPages: 0 }, 4, 4);
    expect(afterEmpty).toEqual({ burstPages: 1, consecutiveEmptyPages: 1 });

    const afterHit = advanceCountersAfterPage(afterEmpty, 4, 6);
    expect(afterHit).toEqual({ burstPages: 2, consecutiveEmptyPages: 0 });
  });

  test("never fetches when collapsed, errored, loading, or exhausted", () => {
    for (const override of [
      { collapsed: true },
      { hasError: true },
      { loading: true },
      { hasMore: false },
      { loadedCount: 0 },
    ]) {
      const decision = evaluateAutoLoad({
        collapsed: false,
        hasMore: true,
        loading: false,
        hasError: false,
        loadedCount: 60,
        filter: { ...baseFilter, query: "patch", category: "major" },
        oldestPostTime: 1700000000,
        timeCutoffSeconds: null,
        sentinelNearViewport: true,
        counters: { burstPages: 0, consecutiveEmptyPages: 0 },
        ...override,
      });
      expect(decision).toEqual({ action: "idle", resetCounters: false });
    }
  });
});

describe("friends activity classification & localization", () => {
  test("separates Steam official announcements from friend activity buckets", () => {
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.PostedAnnouncement })).toBe(
      "official"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.AchievementUnlocked })).toBe(
      "achievements"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.Screenshot })).toBe("media");
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.Video })).toBe("media");
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.ScreenshotTagged })).toBe(
      "media"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.RecommendedGame })).toBe(
      "reviews_status"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.UserStatus })).toBe(
      "reviews_status"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.ReceivedNewGame })).toBe(
      "games_cards"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.PlayedGameFirstTime })).toBe(
      "games_cards"
    );
    expect(classifyFriendEvent({ eEventType: STEAM_USER_NEWS_TYPE.AddedGameToWishlist })).toBe(
      "games_cards"
    );
    expect(classifyFriendEvent({ eEventType: 0, bIsGameActivity: true })).toBe("games_cards");
    expect(classifyFriendEvent({ eEventType: 0, bIsGameActivity: false })).toBeNull();
    expect(classifyFriendEvent(null)).toBeNull();
  });

  test("provides localized Friends category labels across zh-CN, zh-TW, and en-US", () => {
    for (const lang of ["schinese", "tchinese", "english"]) {
      const msg = getMessages(lang);
      expect(msg.friendsTabTitle.length).toBeGreaterThan(0);
      for (const cat of FRIEND_ACTIVITY_CATEGORIES) {
        expect(msg.friendsCategories[cat].length).toBeGreaterThan(0);
      }
    }
    expect(getMessages("schinese").friendsCategories.all).toBe("全部");
    expect(getMessages("english").friendsCategories.all).toBe("All");
    expect(FRIEND_ACTIVITY_CATEGORIES[0]).toBe("games_cards");
    expect(FRIEND_ACTIVITY_CATEGORIES[FRIEND_ACTIVITY_CATEGORIES.length - 1]).toBe("all");
  });

  test("Friends initial load fast-fills up to 2 batches and stops on 1-year limit, end of history, or pure-official streak", () => {
    const now = 1_766_000_000;
    const recentOldest = now - 60 * 86400;

    // Runs up to MAX_FRIENDS_INITIAL_FETCHES fast batches while < 1 year and more history exists.
    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: true,
        storeAvailable: true,
        cachedFriendCount: 12,
        fetchesDone: 0,
        consecutivePureOfficialFetches: 0,
        oldestActivityTime: recentOldest,
        nowSeconds: now,
      })
    ).toEqual({ action: "fetch" });

    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: true,
        storeAvailable: true,
        cachedFriendCount: 120,
        fetchesDone: 1,
        consecutivePureOfficialFetches: 0,
        oldestActivityTime: recentOldest,
        nowSeconds: now,
      })
    ).toEqual({ action: "fetch" });

    // Yields to downward-scroll auto-load after MAX_FRIENDS_INITIAL_FETCHES batches.
    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: true,
        storeAvailable: true,
        cachedFriendCount: 240,
        fetchesDone: MAX_FRIENDS_INITIAL_FETCHES,
        consecutivePureOfficialFetches: 0,
        oldestActivityTime: recentOldest,
        nowSeconds: now,
      })
    ).toEqual({ action: "done", exhausted: false });

    // Exhausted when Steam reports no more history or crosses 1 year.
    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: false,
        storeAvailable: true,
        cachedFriendCount: 5,
        fetchesDone: 0,
        consecutivePureOfficialFetches: 0,
        oldestActivityTime: recentOldest,
        nowSeconds: now,
      })
    ).toEqual({ action: "done", exhausted: true });

    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: true,
        storeAvailable: true,
        cachedFriendCount: 5,
        fetchesDone: 0,
        consecutivePureOfficialFetches: 0,
        oldestActivityTime: now - MAX_FRIENDS_AUTO_AGE_SECONDS - 10,
        nowSeconds: now,
      })
    ).toEqual({ action: "done", exhausted: true });

    // Exhausted when MAX_FRIENDS_PURE_OFFICIAL_FETCHES consecutive batches have zero friend events.
    expect(
      evaluateFriendsInitialLoad({
        hasMoreHistory: true,
        storeAvailable: true,
        cachedFriendCount: 0,
        fetchesDone: 1,
        consecutivePureOfficialFetches: MAX_FRIENDS_PURE_OFFICIAL_FETCHES,
        oldestActivityTime: recentOldest,
        nowSeconds: now,
      })
    ).toEqual({ action: "done", exhausted: true });
  });

  test("runWithFastFriendsDetails skips PostedAnnouncement HTTP fetches while preserving screenshot details", async () => {
    let officialCalled = 0;
    let screenshotCalled = 0;
    let achievementCalled = 0;
    let originalCalled = 0;

    class MockAppActivity {
      m_mapActivityByDay = new Map([
        [
          1765000000,
          {
            allEvents: [
              {
                eEventType: STEAM_USER_NEWS_TYPE.PostedAnnouncement,
                LoadDetails: async () => {
                  officialCalled += 1;
                  return true;
                },
              },
              {
                eEventType: STEAM_USER_NEWS_TYPE.Screenshot,
                LoadDetails: async () => {
                  screenshotCalled += 1;
                  return true;
                },
              },
              {
                eEventType: STEAM_USER_NEWS_TYPE.AchievementUnlocked,
                LoadDetails: async () => {
                  achievementCalled += 1;
                  return false;
                },
              },
            ],
          },
        ],
      ]);

      async LoadDetails(): Promise<boolean> {
        originalCalled += 1;
        return true;
      }
    }

    const activity = new MockAppActivity();
    const protoLoadDetails = MockAppActivity.prototype.LoadDetails;

    // During scoped call: official announcement LoadDetails is skipped; screenshot & achievement run.
    let changed = false;
    await runWithFastFriendsDetails(activity, async () => {
      changed = await activity.LoadDetails();
    });
    expect(changed).toBe(true);
    expect(officialCalled).toBe(0);
    expect(screenshotCalled).toBe(1);
    expect(achievementCalled).toBe(1);
    expect(originalCalled).toBe(0);
    // Prototype method is cleanly restored (no own-property residue left on instance).
    expect(Object.prototype.hasOwnProperty.call(activity, "LoadDetails")).toBe(false);
    expect(activity.LoadDetails).toBe(protoLoadDetails);

    // Restores original LoadDetails even if task throws.
    let threw = false;
    try {
      await runWithFastFriendsDetails(activity, async () => {
        throw new Error("network");
      });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(activity, "LoadDetails")).toBe(false);
    expect(activity.LoadDetails).toBe(protoLoadDetails);

    // Subsequent normal call uses Steam's untouched original LoadDetails.
    await activity.LoadDetails();
    expect(originalCalled).toBe(1);
  });

  test("resolveCurrentFiber switches to alternate when React double-buffering has swapped FiberRoot.current", () => {
    const fiberRoot: { current: ReactFiberNode | null } = { current: null };
    const staleRoot: ReactFiberNode = { return: null, stateNode: fiberRoot };
    const liveRoot: ReactFiberNode = { return: null, stateNode: fiberRoot };
    staleRoot.alternate = liveRoot;
    liveRoot.alternate = staleRoot;

    const staleChild: ReactFiberNode = { return: staleRoot };
    const liveChild: ReactFiberNode = { return: liveRoot };
    staleChild.alternate = liveChild;
    liveChild.alternate = staleChild;

    fiberRoot.current = liveRoot;
    expect(resolveCurrentFiber(staleChild)).toBe(liveChild);
    expect(resolveCurrentFiber(liveChild)).toBe(liveChild);

    fiberRoot.current = staleRoot;
    expect(resolveCurrentFiber(staleChild)).toBe(staleChild);
  });

  test("shouldRevealNativeFriendsFeed fails closed when activity exists or store is unreadable and Fiber filter did not match", () => {
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: false,
        initialLoading: false,
        storeAvailable: true,
        cachedDayCount: 5,
        filterMatched: true,
      })
    ).toBe(false);

    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: true,
        storeAvailable: true,
        cachedDayCount: 5,
        filterMatched: true,
      })
    ).toBe(false);

    // Fail-closed: Steam has cached activity days, yet Fiber matching failed -> keep native feed hidden.
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: true,
        cachedDayCount: 5,
        filterMatched: false,
      })
    ).toBe(false);

    // Fail-closed: Steam store is unreadable (storeAvailable=false) and Fiber did not match -> keep hidden.
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: false,
        cachedDayCount: 0,
        filterMatched: false,
      })
    ).toBe(false);

    // Normal matched case (even if storeAvailable is false, DOM Fiber filter succeeded) -> reveal.
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: true,
        cachedDayCount: 5,
        filterMatched: true,
      })
    ).toBe(true);
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: false,
        cachedDayCount: 0,
        filterMatched: true,
      })
    ).toBe(true);

    // Truly empty game where readable Steam store confirms zero cached days -> safe to reveal.
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: true,
        cachedDayCount: 0,
        filterMatched: false,
      })
    ).toBe(true);
  });

  test("findDaysDisplayControllerFromAncestors locates Steam YG nDaysToDisplay above activityEl", () => {
    let updatedDays = 0;
    const setDays = (days: number) => {
      updatedDays = days;
    };
    const ygFiber: ReactFiberNode = {
      return: null,
      memoizedProps: { nDaysToDisplay: 5, setDaysToDisplay: setDays },
    };
    const yuFiber: ReactFiberNode = { return: ygFiber, memoizedProps: {} };
    const activityElFiber: ReactFiberNode = { return: yuFiber, memoizedProps: {} };

    const found = findDaysDisplayControllerFromAncestors(activityElFiber);
    expect(found).not.toBeNull();
    expect(found!.nDaysToDisplay).toBe(5);
    found!.setDaysToDisplay(24);
    expect(updatedDays).toBe(24);

    expect(findDaysDisplayControllerFromAncestors({ return: null, memoizedProps: {} })).toBeNull();
  });

  test("waitForStoreActivityReady waits for async RestoreActivity and queued merges before history fetch", async () => {
    const appid = 1430190;
    const mapAppActivity = new Map<number, { appActivityByDay: unknown[] }>();
    const setAppsLoading = new Set<number>();
    const mapMergeQueue = new Map<number, Promise<unknown>>();
    let mergeFinished = false;

    const store: SteamAppActivityStoreLike = {
      m_mapAppActivity: mapAppActivity,
      m_setAppsLoading: setAppsLoading,
      m_mapMergeQueue: mapMergeQueue,
      GetAppActivity(id: number) {
        const existing = mapAppActivity.get(id);
        if (!existing && !setAppsLoading.has(id)) {
          setAppsLoading.add(id);
          // Simulate Steam's async RestoreCachedActivity -> FetchLatestActivityFromServer queue.
          setTimeout(() => {
            mapAppActivity.set(id, { appActivityByDay: [{ events: [] }] });
            setAppsLoading.delete(id);
            mapMergeQueue.set(
              id,
              new Promise<void>((resolve) => {
                setTimeout(() => {
                  mergeFinished = true;
                  resolve();
                }, 25);
              })
            );
          }, 25);
        }
        return existing;
      },
      FetchLatestActivity() {
        // Steam's FetchLatestActivity returns void synchronously without awaiting RestoreActivity.
      },
    };

    const ready = await waitForStoreActivityReady(store, appid, {
      pollIntervalMs: 10,
      timeoutMs: 1000,
    });
    expect(ready).toBe(true);
    expect(mapAppActivity.has(appid)).toBe(true);
    expect(setAppsLoading.has(appid)).toBe(false);
    expect(mergeFinished).toBe(true);

    // Cancellation stops waiting immediately.
    const emptyStore: SteamAppActivityStoreLike = {
      m_mapAppActivity: new Map(),
      m_setAppsLoading: new Set([999]),
      GetAppActivity: () => undefined,
    };
    const cancelled = await waitForStoreActivityReady(emptyStore, 999, {
      isCancelled: () => true,
      pollIntervalMs: 10,
      timeoutMs: 1000,
    });
    expect(cancelled).toBe(false);

    // A stalled Steam merge promise must time out cleanly instead of hanging loading state forever.
    const hangingStore: SteamAppActivityStoreLike = {
      m_mapAppActivity: new Map([[42, { appActivityByDay: [] }]]),
      m_setAppsLoading: new Set(),
      m_mapMergeQueue: new Map([[42, new Promise(() => {})]]),
      GetAppActivity: (id) => (id === 42 ? { appActivityByDay: [] } : undefined),
    };
    const started = Date.now();
    const timedOutReady = await waitForStoreActivityReady(hangingStore, 42, {
      pollIntervalMs: 10,
      timeoutMs: 60,
    });
    expect(timedOutReady).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
  });

  test("fetchOlderStoreActivity bounds hung FetchActivityHistory and restores LoadDetails on timeout", async () => {
    class MockActivity {
      m_mapActivityByDay = new Map<number, { allEvents: never[] }>();
      async LoadDetails(): Promise<boolean> {
        return true;
      }
    }

    const activity = new MockActivity();
    const protoLoadDetails = MockActivity.prototype.LoadDetails;

    // Hung FetchActivityHistory -> times out cleanly, returns false, and restores LoadDetails.
    const hangingStore: SteamAppActivityStoreLike = {
      GetAppActivity: () => activity,
      FetchActivityHistory: () => new Promise(() => {}),
    };
    const started = Date.now();
    const okTimeout = await fetchOlderStoreActivity(hangingStore, 730, 100, 60);
    expect(okTimeout).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
    expect(Object.prototype.hasOwnProperty.call(activity, "LoadDetails")).toBe(false);
    expect(activity.LoadDetails).toBe(protoLoadDetails);

    // Rejected FetchActivityHistory -> returns false and restores LoadDetails.
    const failingStore: SteamAppActivityStoreLike = {
      GetAppActivity: () => activity,
      FetchActivityHistory: () => Promise.reject(new Error("cm error")),
    };
    const okReject = await fetchOlderStoreActivity(failingStore, 730, 100, 200);
    expect(okReject).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(activity, "LoadDetails")).toBe(false);
    expect(activity.LoadDetails).toBe(protoLoadDetails);

    // Successful FetchActivityHistory -> returns true and restores LoadDetails.
    const okStore: SteamAppActivityStoreLike = {
      GetAppActivity: () => activity,
      FetchActivityHistory: async () => undefined,
    };
    const okSuccess = await fetchOlderStoreActivity(okStore, 730, 100, 200);
    expect(okSuccess).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(activity, "LoadDetails")).toBe(false);
    expect(activity.LoadDetails).toBe(protoLoadDetails);
  });

  test("readNativeFriendsMetaFromStore marks unrecognized day-list schema as storeAvailable=false", () => {
    // Missing activity (not restored yet) -> unknown, not confirmed empty.
    const unloaded = readNativeFriendsMetaFromStore(
      { GetAppActivity: () => undefined },
      100
    );
    expect(unloaded.storeAvailable).toBe(false);
    expect(unloaded.hasMoreHistory).toBe(true);
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: unloaded.storeAvailable,
        cachedDayCount: unloaded.cachedDayCount,
        filterMatched: false,
      })
    ).toBe(false);

    // Steam returns an activity object, but appActivityByDay was renamed/non-array -> fail closed.
    const renamed = readNativeFriendsMetaFromStore(
      {
        GetAppActivity: () =>
          ({ renamedDays: [{ events: [] }] }) as unknown as { appActivityByDay?: unknown[] },
      },
      100
    );
    expect(renamed.storeAvailable).toBe(false);
    expect(renamed.cachedDayCount).toBe(0);
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: renamed.storeAvailable,
        cachedDayCount: renamed.cachedDayCount,
        filterMatched: false,
      })
    ).toBe(false);

    // Explicitly empty appActivityByDay array -> confirmed empty, safe to reveal.
    const confirmedEmpty = readNativeFriendsMetaFromStore(
      {
        GetAppActivity: () => ({
          appActivityByDay: [],
          m_bNoMoreHistoryAvailable: true,
        }),
      },
      100
    );
    expect(confirmedEmpty.storeAvailable).toBe(true);
    expect(confirmedEmpty.cachedDayCount).toBe(0);
    expect(confirmedEmpty.hasMoreHistory).toBe(false);
    expect(
      shouldRevealNativeFriendsFeed({
        showingFriends: true,
        initialLoading: false,
        storeAvailable: confirmedEmpty.storeAvailable,
        cachedDayCount: confirmedEmpty.cachedDayCount,
        filterMatched: false,
      })
    ).toBe(true);
  });

  test("sanitizeSettings upgrades v1.0 settings and rejects invalid defaultFriendsCategory", () => {
    const upgraded = sanitizeSettings({
      enabled: true,
      hideFeaturedTile: false,
      autoConvertChinese: false,
      openMode: "builtin-modal",
    });
    expect(upgraded.showFriendsTab).toBe(true);
    expect(upgraded.defaultFriendsCategory).toBe("games_cards");
    expect(upgraded.hideFeaturedTile).toBe(false);
    expect(upgraded.openMode).toBe("builtin-modal");

    const invalid = sanitizeSettings({
      showFriendsTab: false,
      defaultFriendsCategory: "nonexistent",
      openMode: "invalid",
    });
    expect(invalid.showFriendsTab).toBe(false);
    expect(invalid.defaultFriendsCategory).toBe("games_cards");
    expect(invalid.openMode).toBe("native-modal");

    const now = 1_766_000_000;
    expect(isFriendHistoryPastAgeLimit(null, now)).toBe(false);
    expect(isFriendHistoryPastAgeLimit(0, now)).toBe(false);
    expect(isFriendHistoryPastAgeLimit(now - MAX_FRIENDS_AUTO_AGE_SECONDS + 1, now)).toBe(false);
    expect(isFriendHistoryPastAgeLimit(now - MAX_FRIENDS_AUTO_AGE_SECONDS - 1, now)).toBe(true);
  });
});
