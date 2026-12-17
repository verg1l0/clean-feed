import {
  DEFAULT_SETTINGS,
  type FriendActivityCategory,
  type PluginSettings,
} from "./types";

const VALID_FRIEND_CATEGORIES = new Set<FriendActivityCategory>([
  "games_cards",
  "achievements",
  "media",
  "reviews_status",
  "all",
]);

const STORAGE_KEY = "clean-feed.settings.v1";

type SettingsListener = (settings: PluginSettings) => void;

const listeners = new Set<SettingsListener>();

let currentSettings: PluginSettings = loadInitialSettings();

export function sanitizeSettings(raw: unknown): PluginSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_SETTINGS.enabled,
    hideFeaturedTile:
      typeof obj.hideFeaturedTile === "boolean"
        ? obj.hideFeaturedTile
        : DEFAULT_SETTINGS.hideFeaturedTile,
    showFriendsTab:
      typeof obj.showFriendsTab === "boolean"
        ? obj.showFriendsTab
        : DEFAULT_SETTINGS.showFriendsTab,
    defaultFriendsCategory:
      typeof obj.defaultFriendsCategory === "string" &&
      VALID_FRIEND_CATEGORIES.has(obj.defaultFriendsCategory as FriendActivityCategory)
        ? (obj.defaultFriendsCategory as FriendActivityCategory)
        : DEFAULT_SETTINGS.defaultFriendsCategory,
    autoConvertChinese:
      typeof obj.autoConvertChinese === "boolean"
        ? obj.autoConvertChinese
        : DEFAULT_SETTINGS.autoConvertChinese,
    openMode:
      obj.openMode === "builtin-modal" || obj.openMode === "native-modal"
        ? obj.openMode
        : DEFAULT_SETTINGS.openMode,
  };
}

function loadInitialSettings(): PluginSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function getSettings(): PluginSettings {
  return currentSettings;
}

export function updateSettings(patch: Partial<PluginSettings>): PluginSettings {
  const next = sanitizeSettings({ ...currentSettings, ...patch });
  currentSettings = next;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / restricted context errors.
  }

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error) {
      console.error("[CleanFeed] settings listener failed:", error);
    }
  }

  return next;
}

export function subscribeSettings(listener: SettingsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
