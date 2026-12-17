import {
  LOCALES,
  SUPPORTED_UI_LOCALES,
  type Messages,
  type UILocale,
} from "./locales";
import type { OfficialEvent } from "./types";

export { LOCALES, SUPPORTED_UI_LOCALES };
export type { Messages, UILocale };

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
  switch (elang) {
    case 6:
    case 29:
      return "zh-CN";
    case 7:
      return "zh-TW";
    case 8:
      return "ru-RU";
    case 10:
      return "ja-JP";
    case 4:
      return "ko-KR";
    case 1:
      return "de-DE";
    case 2:
      return "fr-FR";
    case 5:
    case 27:
      return "es-ES";
    case 11:
    case 22:
      return "pt-BR";
    default:
      return "en-US";
  }
}

export function isChineseUILocale(steamLanguage: string): boolean {
  const locale = resolveUILocale(steamLanguage);
  return locale === "zh-CN" || locale === "zh-TW";
}

export function resolveDateLocale(steamLanguage: string): string {
  const key = steamLanguage.trim().toLowerCase();
  if (key in STEAM_LANGUAGE_TO_BCP47) {
    return STEAM_LANGUAGE_TO_BCP47[key];
  }
  return resolveUILocale(steamLanguage);
}

export function getMessages(steamLanguage: string): Messages {
  return LOCALES[resolveUILocale(steamLanguage)] ?? LOCALES["en-US"];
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
