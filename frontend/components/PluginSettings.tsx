import React, { useEffect, useMemo, useState } from "react";
import { getMessages, resolveUILocale } from "../i18n";
import { getSettings, subscribeSettings, updateSettings } from "../settings";
import { getSteamLanguage } from "../steam/context";
import { clearAllFeedCache } from "../steam/eventsApi";
import { FRIEND_ACTIVITY_CATEGORIES } from "../steam/friendsActivity";
import type { DetailOpenMode, FriendActivityCategory, PluginSettings } from "../types";

export function PluginSettingsPanel(): React.ReactElement {
  const steamLanguage = useMemo(() => getSteamLanguage(), []);
  const messages = useMemo(() => getMessages(steamLanguage), [steamLanguage]);
  const isChineseLocale = useMemo(
    () => resolveUILocale(steamLanguage) !== "en-US",
    [steamLanguage]
  );
  const [settings, setSettings] = useState<PluginSettings>(() => getSettings());

  useEffect(() => subscribeSettings(setSettings), []);

  const rowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "16px",
    padding: "12px 0",
    borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
  };

  const titleStyle: React.CSSProperties = {
    fontSize: "14px",
    fontWeight: 600,
    color: "#ffffff",
    marginBottom: "4px",
  };

  const descStyle: React.CSSProperties = {
    fontSize: "12.5px",
    color: "#8f98a0",
    lineHeight: 1.45,
  };

  const selectStyle: React.CSSProperties = {
    width: "100%",
    marginTop: "8px",
    height: "32px",
    padding: "0 10px",
    borderRadius: "3px",
    border: "1px solid rgba(255, 255, 255, 0.14)",
    background: "rgba(12, 17, 23, 0.85)",
    color: "#e6edf3",
    fontSize: "13px",
    colorScheme: "dark",
  };

  return (
    <div style={{ padding: "8px 4px", color: "#dfe3e6" }}>
      <label style={{ ...rowStyle, cursor: "pointer" }}>
        <div>
          <div style={titleStyle}>{messages.settingsEnableLabel}</div>
          <div style={descStyle}>{messages.settingsEnableDesc}</div>
        </div>
        <input
          type="checkbox"
          checked={settings.enabled}
          onChange={(e) => updateSettings({ enabled: e.target.checked })}
          style={{ width: "18px", height: "18px", marginTop: "2px", cursor: "pointer" }}
        />
      </label>

      <label style={{ ...rowStyle, cursor: "pointer" }}>
        <div>
          <div style={titleStyle}>{messages.settingsHideFeaturedLabel}</div>
          <div style={descStyle}>{messages.settingsHideFeaturedDesc}</div>
        </div>
        <input
          type="checkbox"
          checked={settings.hideFeaturedTile}
          onChange={(e) => updateSettings({ hideFeaturedTile: e.target.checked })}
          style={{ width: "18px", height: "18px", marginTop: "2px", cursor: "pointer" }}
        />
      </label>

      <label style={{ ...rowStyle, cursor: "pointer" }}>
        <div>
          <div style={titleStyle}>{messages.settingsShowFriendsTabLabel}</div>
          <div style={descStyle}>{messages.settingsShowFriendsTabDesc}</div>
        </div>
        <input
          type="checkbox"
          checked={settings.showFriendsTab}
          onChange={(e) => updateSettings({ showFriendsTab: e.target.checked })}
          style={{ width: "18px", height: "18px", marginTop: "2px", cursor: "pointer" }}
        />
      </label>

      {settings.showFriendsTab && (
        <div style={{ padding: "12px 0", borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
          <div style={titleStyle}>{messages.settingsDefaultFriendsCategoryLabel}</div>
          <div style={descStyle}>{messages.settingsDefaultFriendsCategoryDesc}</div>
          <select
            style={selectStyle}
            value={settings.defaultFriendsCategory}
            onChange={(e) =>
              updateSettings({
                defaultFriendsCategory: e.target.value as FriendActivityCategory,
              })
            }
          >
            {FRIEND_ACTIVITY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {messages.friendsCategories[category]}
                {category === "games_cards" ? messages.settingsDefaultFriendsRecommendedSuffix : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {isChineseLocale && (
        <label style={{ ...rowStyle, cursor: "pointer" }}>
          <div>
            <div style={titleStyle}>{messages.settingsAutoConvertChineseLabel}</div>
            <div style={descStyle}>{messages.settingsAutoConvertChineseDesc}</div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoConvertChinese}
            onChange={(e) => {
              clearAllFeedCache();
              updateSettings({ autoConvertChinese: e.target.checked });
            }}
            style={{ width: "18px", height: "18px", marginTop: "2px", cursor: "pointer" }}
          />
        </label>
      )}

      <div style={{ padding: "12px 0" }}>
        <div style={titleStyle}>{messages.settingsOpenModeLabel}</div>
        <div style={descStyle}>{messages.settingsOpenModeDesc}</div>
        <select
          style={selectStyle}
          value={settings.openMode}
          onChange={(e) => updateSettings({ openMode: e.target.value as DetailOpenMode })}
        >
          <option value="native-modal">{messages.openModeNative}</option>
          <option value="builtin-modal">{messages.openModeBuiltin}</option>
        </select>
      </div>
    </div>
  );
}
