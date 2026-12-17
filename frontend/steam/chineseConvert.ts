import {
  ConverterFactory,
  type ConverterFunction,
  type DictGroup,
} from "../vendor/opencc/core.js";
import STCharacters from "../vendor/opencc/dict/STCharacters.js";
import STPhrases from "../vendor/opencc/dict/STPhrases.js";
import TSCharacters from "../vendor/opencc/dict/TSCharacters.js";
import TSPhrases from "../vendor/opencc/dict/TSPhrases.js";
import TWVariants from "../vendor/opencc/dict/TWVariants.js";
import TWVariantsPhrases from "../vendor/opencc/dict/TWVariantsPhrases.js";
import TWVariantsRev from "../vendor/opencc/dict/TWVariantsRev.js";
import TWVariantsRevPhrases from "../vendor/opencc/dict/TWVariantsRevPhrases.js";

const fromCn: DictGroup[] = [[STPhrases, STCharacters]];
const fromTw: DictGroup[] = [[TWVariantsRevPhrases, TWVariantsRev]];
const toCn: DictGroup[] = [[TSPhrases, TSCharacters]];
const toTw: DictGroup[] = [[TWVariantsPhrases, TWVariants]];

export type ChineseConvertDirection = "tw2cn" | "cn2tw";

let tw2cnConverter: ConverterFunction | null = null;
let cn2twConverter: ConverterFunction | null = null;

function getConverter(direction: ChineseConvertDirection): ConverterFunction {
  if (direction === "tw2cn") {
    if (!tw2cnConverter) {
      tw2cnConverter = ConverterFactory(fromTw, toCn);
    }
    return tw2cnConverter;
  }

  if (!cn2twConverter) {
    cn2twConverter = ConverterFactory(fromCn, toTw);
  }
  return cn2twConverter;
}

export function resolveChineseConvertDirection(
  primaryELang: number,
  bodyELang: number
): ChineseConvertDirection | null {
  const isUserSimplified = primaryELang === 6 || primaryELang === 29;
  const isUserTraditional = primaryELang === 7;
  const isBodySimplified = bodyELang === 6 || bodyELang === 29;
  const isBodyTraditional = bodyELang === 7;

  if (isUserSimplified && isBodyTraditional) return "tw2cn";
  if (isUserTraditional && isBodySimplified) return "cn2tw";
  return null;
}

export function convertChinesePlainText(
  text: string,
  direction: ChineseConvertDirection
): string {
  if (!text) return text;
  return getConverter(direction)(text);
}

// Preserve Steam BBCode tags, media embeds, Steam clan image tokens, and URLs untouched.
const PROTECTED_TOKEN_REGEX =
  /(\[img\][\s\S]*?\[\/img\]|\[previewyoutube=[^\]]*\][\s\S]*?\[\/previewyoutube\]|\[[^\]]+\]|\{STEAM_CLAN_(?:LOC_)?IMAGE\}[^\s\[\]<>"']*|https?:\/\/[^\s\[\]<>"']+)/gi;

export function convertSteamBbcodeChinese(
  body: string,
  direction: ChineseConvertDirection
): string {
  if (!body) return body;
  const convert = getConverter(direction);

  return body
    .split(PROTECTED_TOKEN_REGEX)
    .map((segment, index) => (index % 2 === 1 ? segment : convert(segment)))
    .join("");
}
