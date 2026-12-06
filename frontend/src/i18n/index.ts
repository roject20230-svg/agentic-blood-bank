/** Public surface of the i18n module. */
export { I18nProvider, loadDictionary, type I18nValue } from "./I18nProvider";
export { useI18n } from "./useI18n";
export { formatNumber, INTL_LOCALE, interpolate, timeRange } from "./format";
export {
  DEFAULT_LANG,
  LANGS,
  dirOf,
  isLang,
  otherLang,
  preferredLang,
  rememberLang,
  switchLangPath,
  type Dir,
  type Lang,
} from "./lang";
export type { Dictionary, Localized } from "./types";
