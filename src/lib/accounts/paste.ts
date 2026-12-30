import { indonesian, type Translate } from "@/lib/language";
import type { UserLevel, UserRole } from "@/lib/db/schema";
import { countryCode } from "@/lib/timezones";
import { nextUsername } from "./username";
import { parsePhone, PHONE_ERROR } from "./phone";
import { ROLE_LABEL } from "@/lib/labels";
import { getsReportMessages } from "@/lib/permissions";

export const MAX_ROWS = 200;

export interface PasteRow {
  /** Line in the pasted text, from 1. */
  line: number;
  kelompok: string;
  kelompokId: number | null;
  desaId: number | null;
  level: UserLevel | null;
  role: UserRole | null;
  name: string;
  phone: string | null;
  /** The user ID it will get. Null while something is wrong. */
  username: string | null;
  /** Must be fixed before saving. */
  errors: string[];
  /** Worth a look, but can be saved. */
  notes: string[];
}

export interface PasteContext {
  kelompok: { id: number; slug: string; name: string; timezone: string }[];
  desa?: { id: number; slug: string; name: string }[];
  accounts: {
    username: string;
    name: string;
    level: UserLevel;
    role: UserRole | null;
    kelompokId: number | null;
    desaId?: number | null;
    phone: string | null;
    active: boolean;
  }[];
}

const ROLES: Record<string, UserRole> = {
  penerobos: "penerobos",
  ki: "ki",
  imam: "ki",
  kyai: "ki",
  "bapak kyai": "ki",
  "ki/imam": "ki",
  "wakil ki": "wakil_ki",
  wakilki: "wakil_ki",
  "wakil imam": "wakil_ki",
  ku: "ku",
  pku: "pku",
  pengurus: "pengurus",
};

const plain = (text: string) => text.trim().toLowerCase().replace(/[\s-]+/g, " ");

/** Tabs when copied from a spreadsheet, otherwise semicolons or commas. */
function cells(line: string) {
  const by = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
  return line.split(by).map((cell) => cell.trim().replace(/^"(.*)"$/, "$1").trim());
}

/** Reads rows of kelompok, role, name and phone, and says for each what is wrong with it. Saves nothing. */
export function readPaste(text: string, context: PasteContext, t: Translate = indonesian): PasteRow[] {
  const desas = context.desa ?? [];
  const taken = new Set(context.accounts.map((a) => a.username));
  const seen = context.accounts.filter((a) => a.active).map((a) => ({ ...a, line: 0 }));
  const lines = text
    .split(/\r?\n/)
    .map((content, i) => ({ content, line: i + 1 }))
    .filter((l) => l.content.trim());
  if (lines[0] && plain(cells(lines[0].content)[0] ?? "") === "kelompok") lines.shift();

  return lines.map(({ content, line }) => {
    const [where = "", what = "", name = "", number = "", ...extra] = cells(content);
    const errors: string[] = [];
    const notes: string[] = [];

    // Just "Desa" is enough while there is one.
    const desa = desas.find((d) => plain(d.name) === plain(where)) ?? (plain(where) === "desa" && desas.length === 1 ? desas[0] : undefined);
    const isDesa = desa !== undefined || plain(where) === "desa";
    const found = context.kelompok.find((k) => plain(k.name) === plain(where) || plain(k.slug) === plain(where));
    if (!where) errors.push(t("Kelompok kosong.", "The kelompok is empty."));
    else if (isDesa && !desa && desas.length > 1) errors.push(t(`Tulis nama desanya, misalnya ${desas[0]?.name}.`, `Write the name of the desa, such as ${desas[0]?.name}.`));
    else if (!isDesa && !found) errors.push(t(`Kelompok "${where}" belum ada.`, `There is no kelompok "${where}" yet.`));
    const level: UserLevel | null = isDesa ? "desa" : found ? "kelompok" : null;

    const role = ROLES[plain(what)] ?? null;
    if (!what) errors.push(t("Peran kosong.", "The role is empty."));
    else if (!role) errors.push(t(`Peran "${what}" tidak dikenal.`, `"${what}" is not a known role.`));

    if (!name) errors.push(t("Nama kosong.", "The name is empty."));
    else if (name.length > 80) errors.push(t("Nama terlalu panjang.", "The name is too long."));
    if (extra.some(Boolean)) errors.push(t("Kolomnya lebih dari empat.", "There are more than four columns."));

    const phone = number ? parsePhone(number, countryCode(found?.timezone)) : null;
    if (number && !phone) errors.push(t(PHONE_ERROR));
    if (!number && level && getsReportMessages({ level, role })) notes.push(t("Tanpa nomor HP, pesan WhatsApp tidak sampai.", "Without a phone number, WhatsApp messages do not arrive."));

    const kelompokId = found?.id ?? null;
    const desaId = desa?.id ?? null;
    const same = seen.filter(
      (a) => level !== null && a.level === level && a.role === role && a.kelompokId === kelompokId && (a.desaId ?? null) === desaId,
    );
    const place = (a: { line: number }) => (a.line ? t(`di baris ${a.line}`, `on line ${a.line}`) : t("di daftar akun", "in the list of accounts"));
    const twin = same.find((a) => plain(a.name) === plain(name));
    if (twin) errors.push(t(`Sudah ada ${place(twin)}.`, `Already ${place(twin)}.`));
    else if (same[0] && (role === "penerobos" || role === "ki" || role === "ku" || role === "pku")) {
      const [where, who] = [isDesa ? (desa?.name ?? "Desa") : found?.name, role === "penerobos" ? "penerobos" : t(ROLE_LABEL[role])];
      notes.push(t(`${where} sudah punya ${who}: ${same[0].name}.`, `${where} already has a ${who}: ${same[0].name}.`));
    }
    const samePhone = phone ? seen.find((a) => a.phone === phone && a !== twin) : undefined;
    if (samePhone) notes.push(t(`Nomor HP sama dengan ${samePhone.name}. Keduanya harus masuk dengan user ID.`, `Same phone number as ${samePhone.name}. Both have to log in with their user ID.`));

    let username: string | null = null;
    if (!errors.length && level && role) {
      username = nextUsername({ level, role }, found?.slug ?? desa?.slug, taken);
      taken.add(username);
      seen.push({ username, name, level, role, kelompokId, desaId, phone, active: true, line });
    }
    return { line, kelompok: isDesa ? (desa?.name ?? "Desa") : (found?.name ?? where), kelompokId, desaId, level, role, name, phone, username, errors, notes };
  });
}
