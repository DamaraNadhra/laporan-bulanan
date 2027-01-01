/** The longest text someone can search for. */
export const MAX_QUERY = 60;

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** What becomes of the first letter after me- and pe-: kirim, mengirim; periksa, memeriksa; setujui, menyetujui; tutup, menutup. */
const AFTER_PREFIX: Record<string, string> = { k: "eng", p: "em", s: "eny", t: "en" };

function formsOf(word: string) {
  if (/^\d$/.test(word)) return [` ${word} `];
  if (word.length < 3 || /^\d/.test(word)) return [` ${word}`];
  const prefix = /^[kpst][aeiou]\p{L}{2}/u.test(word) && AFTER_PREFIX[word.charAt(0)];
  return prefix ? [word, prefix + word.slice(1)] : [word];
}

/**
 * Whether a text has every word of the query, in any order. Three letters or more count anywhere, so "kirim" finds
 * "dikirim", and "mengirim" too. Two letters or a number only count where a word starts, and a single digit only as a word of its own: "sydney 2"
 * is not every Sydney of 2026.
 */
export function matcher(query: string) {
  const parts = wordsOf(query).map(formsOf);
  return (...texts: (string | null | undefined)[]) => {
    const text = ` ${wordsOf(texts.filter(Boolean).join(" ")).join(" ")} `;
    return parts.length > 0 && parts.every((forms) => forms.some((form) => text.includes(form)));
  };
}

/** The digits of something typed as a phone number, without the 0 or + in front, as they also stand in a stored number. Null for anything else. */
export function phoneDigits(query: string) {
  if (!/^[+()\d\s.-]+$/.test(query)) return null;
  const digits = query.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length >= 3 ? digits : null;
}

/** One line of a longer text, from a little before the first word that was found. */
export function excerpt(text: string, query: string, length = 110) {
  const line = text.replace(/\s+/g, " ").trim();
  const found = wordsOf(query).flatMap(formsOf).map((form) => line.toLowerCase().indexOf(form.trim())).filter((at) => at >= 0);
  const at = Math.min(...found, line.length);
  const from = at === line.length || at < length / 2 ? 0 : line.lastIndexOf(" ", at - 20) + 1;
  const to = from + length >= line.length ? line.length : line.lastIndexOf(" ", from + length);
  return `${from ? "…" : ""}${line.slice(from, to > from ? to : from + length)}${to < line.length ? "…" : ""}`;
}
