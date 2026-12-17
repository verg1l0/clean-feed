import { DEFAULT_SETTINGS, type PluginSettings } from "./types";

const STORAGE_KEY = "clean-feed.settings.v1";

type SettingsListener = (settings: PluginSettings) => void;

const listeners = new Set<SettingsListener>();

let currentSettings: PluginSettings = loadInitialSettings();

function sanitizeSettings(raw: unknown): PluginSettings {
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
