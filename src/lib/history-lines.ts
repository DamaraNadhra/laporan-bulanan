import { both, indonesian, type Translate } from "@/lib/language";
import { NOTULEN_LABEL } from "@/lib/labels";
import { DAY_NAMES, MONTH_NAMES } from "@/lib/time";
import { SWITCH_LABEL } from "@/lib/whatsapp/labels";

/**
 * What admin's history can say, after the person's name. `{}` is a name or a date. Lines are stored in Indonesian, as they
 * were before the app knew English, and put in English when someone reads them. Never change the Indonesian of a line that
 * is live: older entries would no longer be recognised.
 */
export const LINES = {
  "menambah tanya jawab": "added a question and answer",
  "mengubah tanya jawab": "changed a question and answer",
  "menyembunyikan tanya jawab": "hid a question and answer",
  "menampilkan lagi tanya jawab": "showed a question and answer again",
  "menghapus tanya jawab": "deleted a question and answer",
  "mengubah batas kirim bawaan": "changed the usual deadline",
  "mengubah batas kirim {}": "changed the deadline of {}",
  "menutup {}": "closed {}",
  "membuka lagi {}": "reopened {}",
  "mengubah bulan pertama menjadi {}": "changed the first month to {}",
  "menyalakan pengiriman WhatsApp": "turned on sending by WhatsApp",
  "mematikan pengiriman WhatsApp": "turned off sending by WhatsApp",
  "menyalakan notifikasi WhatsApp": "turned on WhatsApp notifications",
  "mematikan notifikasi WhatsApp": "turned off WhatsApp notifications",
  "menyalakan pesan “{}”": "turned on the message “{}”",
  "mematikan pesan “{}”": "turned off the message “{}”",
  "menyalakan bot WhatsApp": "turned on the WhatsApp bot",
  "mematikan bot WhatsApp": "turned off the WhatsApp bot",
  "menyalakan bot untuk pesan pribadi": "turned on the bot for private messages",
  "mematikan bot untuk pesan pribadi": "turned off the bot for private messages",
  "menyalakan bot di grup “{}”": "turned on the bot in the group “{}”",
  "mematikan bot di grup “{}”": "turned off the bot in the group “{}”",
  "mengunci sistem": "locked the system",
  "membuka kunci sistem": "unlocked the system",
  "mengganti pola kata sandi awal": "changed the pattern of first passwords",
  "menghapus pola kata sandi awal": "removed the pattern of first passwords",
  "menambah {}": "added {}",
  "mengganti nama {} menjadi {}": "renamed {} to {}",
  "menghapus {}": "deleted {}",
  "menambah kelompok {}": "added kelompok {}",
  "mengganti nama kelompok {} menjadi {}": "renamed kelompok {} to {}",
  "memindahkan {} ke {}": "moved {} to {}",
  "mengganti zona waktu {}": "changed the time zone of {}",
  "menghapus kelompok {}": "deleted kelompok {}",
  "membuat akun {}": "created the account {}",
  "membuat {} akun sekaligus": "created {} accounts at once",
  "mengubah akun {}": "changed the account {}",
  "memblokir akun {}": "blocked the account {}",
  "membuka blokir akun {}": "unblocked the account {}",
  "mendaftarkan lagi akun {}": "brought back the account {}",
  "mengeluarkan akun {}": "removed the account {}",
  "mengatur ulang kata sandi {}": "reset the password of {}",
  "mengunggah notulen {}": "uploaded the notulen {}",
  "menghapus notulen {}": "deleted the notulen {}",
  "menulis tambahan desa untuk {}": "added a desa addition for {}",
  "mengubah tambahan desa untuk {}": "changed a desa addition for {}",
  "menghapus tambahan desa untuk {}": "deleted a desa addition for {}",
} as const;
export type Line = keyof typeof LINES;

/** The app's own words below a line. What a person typed there is not one of these, and stays as it is. */
export const NOTES = {
  "Menjadi tanggal {} bulan berikutnya, {} waktu Sydney.": "Now the {}th of the next month, {} Sydney time.",
  "Menjadi {}.": "Now {}.",
  "Sampai {}.": "Until {}.",
  "Untuk {}.": "For {}.",
  "Milik {}.": "Belongs to {}.",
  "Nama menjadi {}.": "Name is now {}.",
  "Peran menjadi {}, user ID {}.": "Role is now {}, user ID {}.",
  "Nomor HP diganti.": "Phone number changed.",
} as const;
export type Note = keyof typeof NOTES;

/** Below these lines stands a title, a question or a reason that someone typed. */
const TYPED_NOTE = /tanya jawab|sistem|notulen|tambahan desa/;

export const fill = (template: string, values: readonly (string | number)[]) => {
  let i = 0;
  return template.replace(/\{\}/g, () => String(values[i++] ?? ""));
};

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The one with the most words of its own first, so `menghapus kelompok {}` goes before `menghapus {}`. */
const readers = (table: Record<string, string>) =>
  Object.entries(table)
    .sort(([a], [b]) => b.replaceAll("{}", "").length - a.replaceAll("{}", "").length)
    .map(([id, en]) => ({ en, pattern: id.split("{}").map(escaped).join("(.+?)") }));
const LINE_READERS = readers(LINES).map(({ en, pattern }) => ({ en, pattern: new RegExp(`^${pattern}$`, "s") }));
const NOTE_READERS = readers(NOTES).map(({ en, pattern }) => ({ en, pattern: new RegExp(`^${pattern}(?= (?:Peran menjadi|Nomor HP) |$)`, "s") }));

const MONTH = new RegExp(`\\b(${MONTH_NAMES.id.join("|")})( 20\\d\\d)$`);
const MOMENT = new RegExp(`^(${DAY_NAMES.id.join("|")})( \\d+ )(${MONTH_NAMES.id.join("|")}), (\\d\\d)\\.(\\d\\d) waktu Sydney$`);
const inEnglish = (names: { id: readonly string[]; en: readonly string[] }, name = "") => names.en[names.id.indexOf(name)] ?? name;

/** A month, a moment, a kind of message or of notulen in English. Names stay. */
function value(text: string) {
  if (/^\d\d\.\d\d$/.test(text)) return text.replace(".", ":");
  const moment = MOMENT.exec(text);
  if (moment) return `${inEnglish(DAY_NAMES, moment[1])}${moment[2]}${inEnglish(MONTH_NAMES, moment[3])}, ${moment[4]}:${moment[5]} Sydney time`;
  const message = Object.values(SWITCH_LABEL).find((label) => label.id === text);
  if (message) return message.en;
  const kind = Object.values(NOTULEN_LABEL).find((label) => text.startsWith(`${label.id} `));
  return (kind ? kind.en + text.slice(kind.id.length) : text).replace(MONTH, (_, month: string, year: string) => inEnglish(MONTH_NAMES, month) + year);
}

const ordinals = (text: string) => text.replace(/\b(\d+)th\b/, (_, n: string) => n + (/1\dth$/.test(`${n}th`) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[Number(n) % 10] ?? "th")));

/** A stored line in the reader's language. One nobody recognises is shown as it was stored. */
export function lineText(what: string, t: Translate = indonesian) {
  for (const { en, pattern } of LINE_READERS) {
    const found = pattern.exec(what);
    if (found) return t(both(what, fill(en, found.slice(1).map(value))));
  }
  return what;
}

/** The same for what stands below it. */
export function noteText(what: string, note: string | null, t: Translate = indonesian) {
  if (!note || t.lang === "id" || TYPED_NOTE.test(what)) return note;
  const parts: string[] = [];
  for (let rest = note; rest; ) {
    const hit = NOTE_READERS.map(({ en, pattern }) => ({ en, found: pattern.exec(rest) })).find((r) => r.found);
    if (!hit?.found) return note;
    parts.push(ordinals(fill(hit.en, hit.found.slice(1).map(value))));
    rest = rest.slice(hit.found[0].length).trimStart();
  }
  return parts.join(" ");
}
