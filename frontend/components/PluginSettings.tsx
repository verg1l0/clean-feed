import React, { useEffect, useMemo, useState } from "react";
import { Dropdown, Field, Toggle, type SingleDropdownOption } from "@steambrew/client";
import { getMessages, isChineseUILocale } from "../i18n";
import { getSettings, subscribeSettings, updateSettings } from "../settings";
import { getSteamLanguage } from "../steam/context";
import { clearAllFeedCache } from "../steam/eventsApi";
import { FRIEND_ACTIVITY_CATEGORIES } from "../steam/friendsActivity";
import type { DetailOpenMode, FriendActivityCategory, PluginSettings } from "../types";

export function PluginSettingsPanel(): React.ReactElement {
  const steamLanguage = useMemo(() => getSteamLanguage(), []);
  const messages = useMemo(() => getMessages(steamLanguage), [steamLanguage]);
  const isChineseLocale = useMemo(
    () => isChineseUILocale(steamLanguage),
    [steamLanguage]
  );
  const [settings, setSettings] = useState<PluginSettings>(() => getSettings());

  useEffect(() => subscribeSettings(setSettings), []);

  const friendCategoryOptions = useMemo<SingleDropdownOption[]>(
    () =>
      FRIEND_ACTIVITY_CATEGORIES.map((category) => ({
        data: category,
        label: `${messages.friendsCategories[category]}${
          category === "games_cards" ? messages.settingsDefaultFriendsRecommendedSuffix : ""
        }`,
      })),
    [messages]
  );

  const openModeOptions = useMemo<SingleDropdownOption[]>(
    () => [
      { data: "native-modal" as DetailOpenMode, label: messages.openModeNative },
      { data: "builtin-modal" as DetailOpenMode, label: messages.openModeBuiltin },
    ],
    [messages]
  );

  return (
    <>
      <Field
        label={messages.settingsEnableLabel}
        description={messages.settingsEnableDesc}
        bottomSeparator="standard"
      >
        <Toggle
          value={settings.enabled}
          onChange={(checked) => updateSettings({ enabled: checked })}
        />
      </Field>

      <Field
        label={messages.settingsHideFeaturedLabel}
        description={messages.settingsHideFeaturedDesc}
        bottomSeparator="standard"
      >
        <Toggle
          value={settings.hideFeaturedTile}
          onChange={(checked) => updateSettings({ hideFeaturedTile: checked })}
        />
      </Field>

      <Field
        label={messages.settingsShowFriendsTabLabel}
        description={messages.settingsShowFriendsTabDesc}
        bottomSeparator="standard"
      >
        <Toggle
          value={settings.showFriendsTab}
          onChange={(checked) => updateSettings({ showFriendsTab: checked })}
        />
      </Field>

      {settings.showFriendsTab && (
        <Field
          label={messages.settingsDefaultFriendsCategoryLabel}
          description={messages.settingsDefaultFriendsCategoryDesc}
          childrenLayout="below"
          childrenContainerWidth="max"
          bottomSeparator="standard"
        >
          <Dropdown
            rgOptions={friendCategoryOptions}
            selectedOption={settings.defaultFriendsCategory}
            onChange={(option) =>
              updateSettings({
                defaultFriendsCategory: option.data as FriendActivityCategory,
              })
            }
          />
        </Field>
      )}

      {isChineseLocale && (
        <Field
          label={messages.settingsAutoConvertChineseLabel}
          description={messages.settingsAutoConvertChineseDesc}
          bottomSeparator="standard"
        >
          <Toggle
            value={settings.autoConvertChinese}
            onChange={(checked) => {
              clearAllFeedCache();
              updateSettings({ autoConvertChinese: checked });
            }}
          />
        </Field>
      )}

      <Field
        label={messages.settingsOpenModeLabel}
        description={messages.settingsOpenModeDesc}
        childrenLayout="below"
        childrenContainerWidth="max"
        bottomSeparator="none"
      >
        <Dropdown
          rgOptions={openModeOptions}
          selectedOption={settings.openMode}
          onChange={(option) =>
            updateSettings({ openMode: option.data as DetailOpenMode })
          }
        />
      </Field>
    </>
  );
}
