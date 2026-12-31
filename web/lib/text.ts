import {en, type Key} from './messages/en.ts';
import {fr} from './messages/fr.ts';
import {zh} from './messages/zh.ts';
import {LANGS, type Lang} from './types.ts';
import {fill, type Values} from './fill.ts';

const ALL: Record<Lang, Record<Key, string>> = {en, fr, zh};
const LOCALES: Record<Lang, string> = {en: 'en-GB', fr: 'fr-FR', zh: 'zh-CN'};
/** The language code for the page itself. */
export const htmlLang: Record<Lang, string> = {en: 'en', fr: 'fr', zh: 'zh-Hans'};
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);

/** Everything that depends on the language: texts, prices, dates and lists. */
export function texts(lang: Lang) {
  const t = (key: Key, values?: Values) => fill(ALL[lang][key], values);
  const locale = LOCALES[lang];
  return {
    lang, t,
    /** The CFA franc has no smaller unit, so prices are whole numbers. */
    money: (n: number) => `${n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')}\u00a0FCFA`,
    number: (n: number) => n.toLocaleString(locale),
    list: (items: string[]) => new Intl.ListFormat(locale, {type: 'conjunction'}).format(items),
    date: (day: string) => new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(day)),
    /** 0 is Monday. */
    weekday: (n: number) => new Intl.DateTimeFormat(locale, {weekday: 'long', timeZone: 'UTC'}).format(new Date(Date.UTC(2024, 0, 1 + n)))
  };
}
export type Texts = ReturnType<typeof texts>;
