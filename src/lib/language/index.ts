/** What the app itself says stands in the code in both languages, side by side: `t("Simpan", "Save")`. */
export const LANGS = ["id", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Until someone chooses. */
export const DEFAULT_LANG: Lang = "id";

export const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** A text that has not been put in one language yet, such as an error or a label. `t` turns it into words. */
export interface Text {
  readonly id: string;
  readonly en: string;
}

/** Puts a text in one language. Everything that makes sentences or dates takes one, and speaks Indonesian without it. */
export interface Translate {
  (id: string, en: string): string;
  (text: Text): string;
  readonly lang: Lang;
}

function translator(lang: Lang): Translate {
  const pick = (id: string | Text, en?: string) => (typeof id === "string" ? (lang === "en" ? (en ?? id) : id) : id[lang]);
  return Object.assign(pick, { lang });
}

/** For what is always in Indonesian: the report itself and its PDF. */
export const indonesian = translator("id");
export const english = translator("en");
/** Null is someone who never chose. */
export const translate = (lang: Lang | null | undefined) => ((lang ?? DEFAULT_LANG) === "en" ? english : indonesian);

export const both = (id: string, en: string): Text => ({ id, en });

/** The same for a sentence with a date or a number in it: `inBoth((t) => t(...))`. */
export const inBoth = (say: (t: Translate) => string): Text => ({ id: say(indonesian), en: say(english) });

/** A text that is part of the report, or is typed exactly like this: the same for everyone, whatever language they chose. */
export const onlyIndonesian = (text: string) => text;

/** `1 photo`, `3 photos`. Only English needs it. `shown` is the number as it should be written, such as `1,250`. */
export const plural = (n: number, one: string, many = `${one}s`, shown = String(n)) => `${shown} ${n === 1 ? one : many}`;
