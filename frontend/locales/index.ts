import { DE_DE } from "./de-DE";
import { EN_US } from "./en-US";
import { ES_ES } from "./es-ES";
import { FR_FR } from "./fr-FR";
import { JA_JP } from "./ja-JP";
import { KO_KR } from "./ko-KR";
import { PT_BR } from "./pt-BR";
import { RU_RU } from "./ru-RU";
import type { Messages, UILocale } from "./types";
import { ZH_CN } from "./zh-CN";
import { ZH_TW } from "./zh-TW";

export const LOCALES: Record<UILocale, Messages> = {
  "en-US": EN_US,
  "zh-CN": ZH_CN,
  "zh-TW": ZH_TW,
  "ru-RU": RU_RU,
  "ja-JP": JA_JP,
  "ko-KR": KO_KR,
  "de-DE": DE_DE,
  "fr-FR": FR_FR,
  "es-ES": ES_ES,
  "pt-BR": PT_BR,
};

export const SUPPORTED_UI_LOCALES: UILocale[] = Object.keys(LOCALES) as UILocale[];

export type { Messages, UILocale };
