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
  resolveUILocale,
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

  test("selects zh-CN, zh-TW, or en-US UI locale", () => {
    expect(resolveUILocale("schinese")).toBe("zh-CN");
    expect(resolveUILocale("tchinese")).toBe("zh-TW");
    expect(resolveUILocale("russian")).toBe("en-US");
    expect(resolveUILocale("japanese")).toBe("en-US");
    expect(getMessages("tchinese").sectionTitle).toBe("官方動態");
    expect(getMessages("russian").sectionTitle).toBe("Official Activity");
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
