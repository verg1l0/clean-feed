import { resolveELanguage } from "../i18n";
import type { OfficialEvent, SteamNavigator, SteamWindowLike } from "../types";
import { resolveChineseConvertDirection } from "./chineseConvert";
import { walkDocumentFibers } from "./fiberAnchor";

interface MapLike<K, V> {
  get?: (key: K) => V | undefined;
  set?: (key: K, value: V) => unknown;
}

interface SteamPartnerEventModel {
  clanSteamID?: {
    constructor?: new (id: string) => unknown;
  };
  name?: MapLike<number, string>;
  description?: MapLike<number, string>;
}

interface SteamPartnerEventStore {
  m_mapExistingEvents?: Map<string, SteamPartnerEventModel>;
  GetClanEventModel?: (gid: string) => SteamPartnerEventModel | undefined;
  InsertEventModelFromClanEventData?: (
    clanSteamID: unknown,
    rawData: unknown
  ) => SteamPartnerEventModel | undefined;
}

interface SteamGlobalWindow {
  partnerEventStore?: SteamPartnerEventStore;
  tempNavStore?: {
    m_locationPathname?: string;
    GetNavigator?: () => SteamNavigator | undefined;
  };
  SteamUIStore?: {
    ActiveWindowInstance?: {
      Navigator?: SteamNavigator;
      BrowserWindow?: Window;
    };
    WindowStore?: {
      SteamUIWindows?: SteamWindowLike[];
    };
  };
  SteamClient?: {
    URL?: {
      ExecuteSteamURL?: (url: string) => void;
    };
    Browser?: {
      OpenURL?: (url: string) => void;
    };
  };
  g_PopupManager?: {
    m_mapPopups?: Map<string, SteamWindowLike>;
  };
}

interface SteamEventModalInstance {
  m_refScroll?: { current?: HTMLElement | null };
  m_refContent?: { current?: HTMLElement | null };
  m_refScrollAnchor?: { current?: { GetDOM?: () => HTMLElement | null } | null };
  GetPaddingTop?: () => number;
}

let activePartnerStoreSyncCleanup: (() => void) | null = null;
let activeScrollStabilizerCleanup: (() => void) | null = null;

function getSteamWindow(): SteamGlobalWindow {
  return window as unknown as SteamGlobalWindow;
}

export function disposeSteamContextEffects(): void {
  activePartnerStoreSyncCleanup?.();
  activePartnerStoreSyncCleanup = null;
  activeScrollStabilizerCleanup?.();
  activeScrollStabilizerCleanup = null;
}

export function getSteamLanguage(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get("LANGUAGE");
    if (paramLang) return paramLang;
  } catch {
    // ignore
  }

  try {
    const htmlLang = document.documentElement?.lang;
    if (htmlLang) return htmlLang;
  } catch {
    // ignore
  }

  return navigator.language || "english";
}

export function getActiveRouteAppId(): number | null {
  try {
    const pathname = getSteamWindow().tempNavStore?.m_locationPathname;
    if (typeof pathname === "string") {
      const match = pathname.match(/\/library\/app\/(\d+)/i);
      if (match) {
        const id = Number(match[1]);
        if (Number.isInteger(id) && id > 0) return id;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function extractDocumentFromHookContext(ctx: unknown): Document | null {
  if (!ctx || typeof ctx !== "object") return null;
  const candidate = ctx as SteamWindowLike;

  const doc =
    candidate.m_popup?.document ??
    candidate.m_popup?.window?.document ??
    candidate.BrowserWindow?.document ??
    candidate.window?.document ??
    candidate.document ??
    null;

  return doc && typeof doc.querySelector === "function" ? doc : null;
}

export function getOpenLibraryDocuments(): Document[] {
  const docs = new Set<Document>();
  const sw = getSteamWindow();

  const tryAdd = (entry: SteamWindowLike | undefined | null) => {
    if (!entry) return;
    try {
      if (entry.IsGamepadUIOverlayWindow?.()) return;
    } catch {
      // ignore
    }
    const doc = extractDocumentFromHookContext(entry);
    if (doc) docs.add(doc);
  };

  try {
    const steamWindows = sw.SteamUIStore?.WindowStore?.SteamUIWindows;
    if (Array.isArray(steamWindows)) {
      for (const win of steamWindows) {
        tryAdd(win);
      }
    }
  } catch {
    // ignore
  }

  try {
    const popups = sw.g_PopupManager?.m_mapPopups;
    if (popups && typeof popups.values === "function") {
      for (const popup of popups.values()) {
        tryAdd(popup);
      }
    }
  } catch {
    // ignore
  }

  try {
    if (sw.SteamUIStore?.ActiveWindowInstance) {
      tryAdd(sw.SteamUIStore.ActiveWindowInstance);
    }
  } catch {
    // ignore
  }

  if (docs.size === 0 && typeof document !== "undefined") {
    docs.add(document);
  }

  return Array.from(docs);
}

export function buildNewsHubOverlayUrl(event: OfficialEvent): string {
  const url = new URL(`https://store.steampowered.com/news/app/${event.appid}`);
  if (event.clanSteamId) {
    url.searchParams.set("emclan", event.clanSteamId);
  }
  url.searchParams.set("emgid", event.gid);
  return url.toString();
}

function applyLocalizedEventContent(
  model: SteamPartnerEventModel,
  primaryELang: number,
  event: OfficialEvent
): void {
  try {
    // Steam's PartnerEventModel uses MobX ObservableMap (not `instanceof window.Map`).
    if (typeof model.name?.set === "function") {
      model.name.set(primaryELang, event.title);
      if (primaryELang === 29) model.name.set(6, event.title);
    }
    if (typeof model.description?.set === "function" && event.bodyRaw) {
      model.description.set(primaryELang, event.bodyRaw);
      if (primaryELang === 29) model.description.set(6, event.bodyRaw);
    }
  } catch (error) {
    console.warn("[CleanFeed] Failed to patch PartnerEventModel:", error);
  }
}

function buildSeedRawEvent(rawData: unknown, primaryELang: number, event: OfficialEvent): unknown {
  if (!rawData || typeof rawData !== "object") return rawData;
  const raw = rawData as Record<string, unknown>;
  const body =
    raw.announcement_body && typeof raw.announcement_body === "object"
      ? (raw.announcement_body as Record<string, unknown>)
      : null;

  if (!body) return rawData;

  return {
    ...raw,
    announcement_body: {
      ...body,
      language: primaryELang,
      headline: event.title,
      body: event.bodyRaw,
    },
  };
}

function findSteamIdConstructor(
  store: SteamPartnerEventStore
): (new (id: string) => unknown) | null {
  try {
    const map = store.m_mapExistingEvents;
    if (!map || typeof map.values !== "function") return null;
    for (const model of map.values()) {
      const ctor = model?.clanSteamID?.constructor;
      if (typeof ctor === "function") return ctor;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * When a publisher only provides the opposite Chinese script (e.g., Traditional
 * Chinese while the user runs Simplified Chinese), Steam's native PartnerEvent
 * modal would normally fall back to English (0). Pre-seeding or patching the
 * model in window.partnerEventStore lets the native modal display our Chinese
 * (or converted Simplified) text directly.
 */
function syncFallbackChineseToPartnerStore(event: OfficialEvent): boolean {
  activePartnerStoreSyncCleanup?.();
  activePartnerStoreSyncCleanup = null;

  const primaryELang = resolveELanguage(getSteamLanguage());
  if (!resolveChineseConvertDirection(primaryELang, event.bodyLanguage)) {
    return false;
  }

  const store = getSteamWindow().partnerEventStore;
  if (!store) return false;

  try {
    let model = store.GetClanEventModel?.(event.gid);

    if (
      !model &&
      event.rawData &&
      event.clanSteamId &&
      typeof store.InsertEventModelFromClanEventData === "function"
    ) {
      const CSteamID = findSteamIdConstructor(store);
      if (CSteamID) {
        const seededRaw = buildSeedRawEvent(event.rawData, primaryELang, event);
        model = store.InsertEventModelFromClanEventData(
          new CSteamID(event.clanSteamId),
          seededRaw
        );
      }
    }

    if (model) {
      applyLocalizedEventContent(model, primaryELang, event);
      return true;
    }
  } catch (error) {
    console.warn("[CleanFeed] Failed to pre-seed partnerEventStore:", error);
  }

  let attempts = 0;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    if (activePartnerStoreSyncCleanup === stop) {
      activePartnerStoreSyncCleanup = null;
    }
  };

  const timer = window.setInterval(() => {
    attempts += 1;
    const loaded = store.GetClanEventModel?.(event.gid);
    if (loaded) {
      applyLocalizedEventContent(loaded, primaryELang, event);
      stop();
      return;
    }
    if (attempts >= 35) {
      stop();
    }
  }, 80);

  activePartnerStoreSyncCleanup = stop;
  return false;
}

function findNativeEventModalInstance(
  doc: Document,
  targetGid: string
): SteamEventModalInstance | null {
  let matched: SteamEventModalInstance | null = null;

  walkDocumentFibers(doc, (node) => {
    const inst = node.stateNode as SteamEventModalInstance | null | undefined;
    const initialEvent = node.memoizedProps?.initialEvent as { GID?: string } | undefined;
    if (
      inst &&
      typeof inst === "object" &&
      inst.m_refScroll &&
      inst.m_refScrollAnchor &&
      initialEvent?.GID === targetGid
    ) {
      matched = inst;
      return true;
    }
    return false;
  });

  return matched;
}

/**
 * Steam's native PartnerEvent modal prepends newer posts above an old target
 * post; as large images inside those newer posts finish loading, they push the
 * target post down off-screen because Steam only adjusts scrollTop once.
 * This pins scrollTop to the clicked post's top while images above settle,
 * and immediately yields the moment the user interacts.
 */
function stabilizeNativeEventModalScroll(doc: Document | undefined, targetGid: string): void {
  activeScrollStabilizerCleanup?.();
  activeScrollStabilizerCleanup = null;

  if (!doc) return;
  const win = doc.defaultView ?? window;
  let stopped = false;
  let attachedScrollEl: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let findAttempts = 0;
  let findTimer: number | null = null;
  let endTimer: number | null = null;
  let settleRaf: number | null = null;
  const alignTimers: number[] = [];

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (findTimer !== null) win.clearInterval(findTimer);
    if (endTimer !== null) win.clearTimeout(endTimer);
    if (settleRaf !== null) win.cancelAnimationFrame(settleRaf);
    for (const id of alignTimers) {
      win.clearTimeout(id);
    }
    alignTimers.length = 0;
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (attachedScrollEl) {
      attachedScrollEl.removeEventListener("wheel", stop, true);
      attachedScrollEl.removeEventListener("pointerdown", stop, true);
      attachedScrollEl.removeEventListener("touchstart", stop, true);
      attachedScrollEl.removeEventListener("keydown", stop, true);
      attachedScrollEl = null;
    }
    if (activeScrollStabilizerCleanup === stop) {
      activeScrollStabilizerCleanup = null;
    }
  };

  activeScrollStabilizerCleanup = stop;

  const tryAttach = () => {
    if (stopped) return;
    findAttempts += 1;
    if (findAttempts > 40) {
      stop();
      return;
    }

    const inst = findNativeEventModalInstance(doc, targetGid);
    const scrollEl = inst?.m_refScroll?.current;
    const contentEl = inst?.m_refContent?.current;
    const anchorEl = inst?.m_refScrollAnchor?.current?.GetDOM?.();

    if (!inst || !scrollEl || !contentEl || !anchorEl) return;

    if (findTimer !== null) {
      win.clearInterval(findTimer);
      findTimer = null;
    }

    const alignToAnchor = () => {
      if (stopped || !scrollEl.isConnected) {
        stop();
        return;
      }
      const currentAnchor = inst.m_refScrollAnchor?.current?.GetDOM?.();
      if (!currentAnchor || !currentAnchor.isConnected) return;
      const paddingTop =
        typeof inst.GetPaddingTop === "function" ? inst.GetPaddingTop() : 0;
      const desiredTop = Math.max(0, currentAnchor.offsetTop - paddingTop);
      if (Math.abs(scrollEl.scrollTop - desiredTop) > 2) {
        scrollEl.scrollTop = desiredTop;
      }
    };

    const scheduleAlign = () => {
      if (stopped) return;
      if (settleRaf !== null) win.cancelAnimationFrame(settleRaf);
      settleRaf = win.requestAnimationFrame(() => {
        settleRaf = null;
        alignToAnchor();
      });
    };

    attachedScrollEl = scrollEl;
    scrollEl.addEventListener("wheel", stop, { capture: true, passive: true });
    scrollEl.addEventListener("pointerdown", stop, { capture: true, passive: true });
    scrollEl.addEventListener("touchstart", stop, { capture: true, passive: true });
    scrollEl.addEventListener("keydown", stop, { capture: true });

    const RO = win.ResizeObserver ?? window.ResizeObserver;
    if (typeof RO === "function") {
      resizeObserver = new RO(() => scheduleAlign());
      resizeObserver.observe(contentEl);
      for (const child of Array.from(contentEl.children)) {
        resizeObserver.observe(child);
      }
    }

    alignToAnchor();
    for (const delay of [180, 500, 1100]) {
      alignTimers.push(win.setTimeout(scheduleAlign, delay));
    }
    endTimer = win.setTimeout(stop, 3200);
  };

  findTimer = win.setInterval(tryAttach, 60);
  win.requestAnimationFrame(tryAttach);
}

/**
 * Opens Steam's native in-Library PartnerEvent overlay right on top of the
 * current game detail page. Closing it returns directly to the Library page
 * without losing scroll position or filters.
 */
export function openNativeInLibraryEventModal(
  event: OfficialEvent,
  ownerDoc?: Document
): boolean {
  syncFallbackChineseToPartnerStore(event);

  const sw = getSteamWindow();
  const navigators: Array<SteamNavigator | undefined> = [
    sw.SteamUIStore?.ActiveWindowInstance?.Navigator,
    sw.tempNavStore?.GetNavigator?.(),
  ];

  for (const nav of navigators) {
    if (nav && typeof nav.App === "function") {
      try {
        nav.App(event.appid, { gidPartnerEvent: event.gid });
        stabilizeNativeEventModalScroll(ownerDoc, event.gid);
        return true;
      } catch (error) {
        console.warn("[CleanFeed] Native event modal navigation failed:", error);
      }
    }
  }

  return false;
}

/**
 * Opens the official Steam News Hub page inside the Steam client (never the system browser).
 */
export function openInSteamNewsHub(event: OfficialEvent, ownerDoc?: Document): boolean {
  const targetUrl = buildNewsHubOverlayUrl(event);
  const steamUrl = `steam://openurl/${targetUrl}`;
  const sw = getSteamWindow();

  try {
    if (typeof sw.SteamClient?.URL?.ExecuteSteamURL === "function") {
      sw.SteamClient.URL.ExecuteSteamURL(steamUrl);
      return true;
    }
  } catch {
    // fall through
  }

  try {
    if (typeof sw.SteamClient?.Browser?.OpenURL === "function") {
      sw.SteamClient.Browser.OpenURL(steamUrl);
      return true;
    }
  } catch {
    // fall through
  }

  try {
    const doc = ownerDoc ?? document;
    const anchor = doc.createElement("a");
    anchor.href = steamUrl;
    anchor.style.position = "fixed";
    anchor.style.left = "-9999px";
    anchor.style.top = "-9999px";
    doc.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => anchor.remove(), 500);
    return true;
  } catch (error) {
    console.warn("[CleanFeed] Failed to dispatch steam://openurl:", error);
    return false;
  }
}
