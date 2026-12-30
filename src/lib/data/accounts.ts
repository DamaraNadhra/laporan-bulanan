import { both, inBoth, indonesian, type Text, type Translate } from "@/lib/language";
import { and, asc, eq, sql } from "drizzle-orm";
import { readPaste, MAX_ROWS } from "@/lib/accounts/paste";
import { parsePhone, PHONE_ERROR } from "@/lib/accounts/phone";
import { nextUsername } from "@/lib/accounts/username";
import { resetPassword } from "@/lib/auth/account";
import { defaultPassword, randomPassword } from "@/lib/auth/default-password";
import { clearFailures } from "@/lib/auth/login";
import { hashPassword } from "@/lib/auth/password";
import { fillPattern } from "@/lib/auth/password-pattern";
import { deleteUserSessions } from "@/lib/auth/session";
import { desa, kelompok, users, type UserLevel, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { ROLE_LABEL, roleLabel } from "@/lib/labels";
import { assertAllowed, canManageAccounts, type Viewer } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { countryCode } from "@/lib/timezones";
import { listDesa, pickDesa } from "./desa-list";
import { note as historyNote, record } from "./history";
import { listKelompok } from "./kelompok";

export interface AccountRow {
  id: number;
  username: string;
  name: string;
  level: UserLevel;
  role: UserRole | null;
  kelompokId: number | null;
  kelompokName: string | null;
  /** Only for level `desa`. */
  desaId: number | null;
  desaName: string | null;
  /** Only ever read through functions that ask `canManageAccounts`. */
  phone: string | null;
  active: boolean;
  blockedAt: Date | null;
}

/** The name of the kelompok or desa an account belongs to. */
export const placeName = (a: Pick<AccountRow, "kelompokName" | "desaName">) => a.kelompokName ?? a.desaName;

const COLUMNS = {
  id: users.id,
  username: users.username,
  name: users.name,
  level: users.level,
  role: users.role,
  kelompokId: users.kelompokId,
  kelompokName: kelompok.name,
  desaId: users.desaId,
  desaName: sql<string | null>`case when ${users.level} = 'desa' then ${desa.name} end`,
  phone: users.phone,
  active: users.active,
  blockedAt: users.blockedAt,
};

/** The desa of a desa account, or of a kelompok account's kelompok. */
const itsDesa = sql`${desa.id} = coalesce(${users.desaId}, ${kelompok.desaId})`;

/** Every account: desa by desa, the kelompok first, then admin. In one place by role, then by user ID, so the letters follow each other. */
export async function listAccounts(db: Db, viewer: Viewer): Promise<AccountRow[]> {
  assertAllowed(canManageAccounts(viewer));
  return db
    .select(COLUMNS)
    .from(users)
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .leftJoin(desa, itsDesa)
    .orderBy(asc(desa.sortOrder), asc(desa.name), asc(kelompok.sortOrder), asc(kelompok.name), asc(users.level), asc(users.role), asc(users.username));
}

export async function getAccountRow(db: Db, viewer: Viewer, id: number): Promise<AccountRow> {
  assertAllowed(canManageAccounts(viewer));
  const [row] = await db
    .select(COLUMNS)
    .from(users)
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .leftJoin(desa, itsDesa)
    .where(eq(users.id, id));
  if (!row) throw new NotFoundError(both("Akun tidak ditemukan.", "Account not found."));
  return row;
}

export interface AccountInput {
  level: UserLevel;
  role: UserRole | null;
  kelompokId: number | null;
  /** For level `desa`. May be left out while there is one desa. */
  desaId?: number | null;
  name: string;
  /** As typed. Empty for none. */
  phone: string;
}

/** An account just made or reset, with its password in plain text. Show it once and store it nowhere. */
export interface Credentials {
  id: number;
  username: string;
  password: string;
  name: string;
  /** `Penerobos Sydney 1` */
  role: Text;
  /** Why the password is random although there is a pattern. */
  note: Text | null;
}

type Place = { slug: string; name: string; timezone?: string } | null;

async function checkInput(db: Db, viewer: Viewer, input: AccountInput) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80) throw new RuleError("name", both("Tulis nama, paling panjang 80 huruf.", "Write a name, 80 letters at most."));
  const level = input.level;
  const role = level === "admin" ? null : input.role;
  if (level !== "admin" && !role) throw new RuleError("role", both("Pilih perannya.", "Choose the role."));
  let place: Place = null;
  if (level === "kelompok") {
    place = (await listKelompok(db, viewer)).find((k) => k.id === input.kelompokId) ?? null;
    if (!place) throw new RuleError("kelompok", both("Pilih kelompoknya.", "Choose the kelompok."));
  }
  const itsDesa = level === "desa" ? await pickDesa(db, viewer, input.desaId) : null;
  if (itsDesa) place = itsDesa;
  const typed = input.phone.trim();
  const phone = typed ? parsePhone(typed, countryCode(place?.timezone)) : null;
  if (typed && !phone) throw new RuleError("phone", PHONE_ERROR);
  return { values: { name, level, role, kelompokId: level === "kelompok" ? input.kelompokId : null, desaId: itsDesa?.id ?? null, phone }, place };
}

/** One at a time from here on, so two admins cannot be given the same user ID. */
const lockUsernames = (tx: Db) => tx.execute(sql`select pg_advisory_xact_lock(727501)`);

const takenUsernames = async (tx: Db) => new Set((await tx.select({ u: users.username }).from(users)).map((r) => r.u));

async function kiNames(db: Db) {
  const rows = await db
    .select({ kelompokId: users.kelompokId, name: users.name })
    .from(users)
    .where(and(eq(users.role, "ki"), eq(users.active, true)))
    .orderBy(asc(users.id));
  const names = new Map<number, string>();
  for (const r of rows) if (r.kelompokId !== null && !names.has(r.kelompokId)) names.set(r.kelompokId, r.name);
  return names;
}

/** Admin accounts always get a random password: everyone could guess one that follows the pattern. */
function firstPassword(
  pattern: string | null,
  who: { level: UserLevel; role: UserRole | null; name: string },
  place: Place,
  ki: string | undefined,
): { password: string; note: Text | null } {
  if (who.level === "admin") return { password: randomPassword(), note: pattern === null ? null : both("Akun admin selalu mendapat kata sandi acak.", "An admin account always gets a random password.") };
  const values = {
    peran: who.role && ROLE_LABEL[who.role].id,
    kelompok: who.level === "desa" ? "desa" : place?.name,
    nama: who.name,
    ki: who.role === "ki" ? who.name : ki,
  };
  const random = pattern !== null && fillPattern(pattern, values).missing.includes("ki");
  return {
    password: defaultPassword(pattern, values),
    note: random ? both("Dibuat acak, karena polanya memakai nama KI dan KI-nya belum ada.", "Made at random, because the pattern uses the name of the KI and there is no KI yet.") : null,
  };
}

/** Makes one or more accounts, all or none. The passwords come back once. */
export async function createAccounts(db: Db, viewer: Viewer, inputs: AccountInput[]): Promise<Credentials[]> {
  assertAllowed(canManageAccounts(viewer));
  if (!inputs.length) throw new RuleError("empty", both("Belum ada akun untuk disimpan.", "There are no accounts to save yet."));
  if (inputs.length > MAX_ROWS) throw new RuleError("too_many", both(`Paling banyak ${MAX_ROWS} akun sekaligus.`, `At most ${MAX_ROWS} accounts at once.`));
  const checked = [];
  for (const input of inputs) checked.push(await checkInput(db, viewer, input));

  const { defaultPasswordPattern: pattern } = await getSettings(db);
  const ki = await kiNames(db);
  for (const { values } of checked) {
    if (values.role === "ki" && values.kelompokId !== null && !ki.has(values.kelompokId)) ki.set(values.kelompokId, values.name);
  }
  const ready = await Promise.all(
    checked.map(async ({ values, place }) => {
      const first = firstPassword(pattern, values, place, values.kelompokId === null ? undefined : ki.get(values.kelompokId));
      return { values, place, ...first, passwordHash: await hashPassword(first.password) };
    }),
  );

  return db.transaction(async (tx) => {
    await lockUsernames(tx);
    const taken = await takenUsernames(tx);
    const made: Credentials[] = [];
    for (const { values, place, password, note, passwordHash } of ready) {
      const username = nextUsername(values, place?.slug, taken);
      taken.add(username);
      const [row] = await tx.insert(users).values({ ...values, username, passwordHash }).returning({ id: users.id });
      if (!row) throw new Error("Account could not be created");
      made.push({ id: row.id, username, password, name: values.name, role: inBoth((t) => roleLabel(values, place?.name, t)), note });
    }
    const [only] = made;
    if (made.length === 1 && only) await record(tx, viewer, "membuat akun {}", [only.username], historyNote("Untuk {}.", only.name));
    else await record(tx, viewer, "membuat {} akun sekaligus", [made.length], `${made.map((m) => m.username).join(", ")}.`);
    return made;
  });
}

/** What a pasted list would do. Saves nothing. */
export async function checkPaste(db: Db, viewer: Viewer, text: string, t: Translate = indonesian) {
  assertAllowed(canManageAccounts(viewer));
  const rows = readPaste(text, { kelompok: await listKelompok(db, viewer), desa: await listDesa(db, viewer), accounts: await listAccounts(db, viewer) }, t);
  if (!rows.length) throw new RuleError("empty", both("Belum ada baris yang bisa dibaca.", "There is no line that can be read yet."));
  if (rows.length > MAX_ROWS) throw new RuleError("too_many", both(`Paling banyak ${MAX_ROWS} baris sekaligus.`, `At most ${MAX_ROWS} lines at once.`));
  return rows;
}

/** Checks the list again and makes every account in it, or none when a row is wrong. */
export async function createFromPaste(db: Db, viewer: Viewer, text: string) {
  const rows = await checkPaste(db, viewer, text);
  if (rows.some((r) => r.errors.length)) throw new RuleError("rows_wrong", both("Masih ada baris yang salah. Periksa lagi daftarnya.", "Some lines are still wrong. Check the list again."));
  return createAccounts(
    db,
    viewer,
    rows.map((r) => ({
      level: r.level ?? "kelompok",
      role: r.role,
      kelompokId: r.kelompokId,
      desaId: r.desaId,
      name: r.name,
      phone: r.phone ? `+${r.phone}` : "",
    })),
  );
}

/** A new role or kelompok also gives a new user ID, so the ID keeps saying who it is. */
export async function updateAccount(db: Db, viewer: Viewer, id: number, input: AccountInput): Promise<{ username: string }> {
  const before = await getAccountRow(db, viewer, id);
  if (!before.active) throw new RuleError("inactive", both("Daftarkan lagi dulu akunnya.", "Bring the account back first."));
  if (id === viewer.id && input.level !== "admin") throw new RuleError("self", both("Peran akun sendiri tidak bisa diubah.", "You cannot change the role of your own account."));
  const { values, place } = await checkInput(db, viewer, input);
  const moved = before.level !== values.level || before.role !== values.role || before.kelompokId !== values.kelompokId || before.desaId !== values.desaId;
  return db.transaction(async (tx) => {
    let username = before.username;
    if (moved) {
      await lockUsernames(tx);
      username = nextUsername(values, place?.slug, await takenUsernames(tx));
    }
    await tx.update(users).set({ ...values, username, updatedAt: new Date() }).where(eq(users.id, id));
    const changes = [
      before.name !== values.name && historyNote("Nama menjadi {}.", values.name),
      moved && historyNote("Peran menjadi {}, user ID {}.", roleLabel(values, place?.name), username),
      before.phone !== values.phone && historyNote("Nomor HP diganti."),
    ].filter(Boolean);
    if (changes.length) await record(tx, viewer, "mengubah akun {}", [before.username], changes.join(" "));
    return { username };
  });
}

const OFF = /^nonaktif-\d+-/;

/** The user ID an account has, or had before it was switched off. */
export const shownUsername = (username: string) => username.replace(OFF, "");

/** Keeps someone out for now. The account keeps its user ID, place and password, so unblocking puts everything back. */
export async function setAccountBlocked(db: Db, viewer: Viewer, id: number, blocked: boolean) {
  const before = await getAccountRow(db, viewer, id);
  if (id === viewer.id) throw new RuleError("self", both("Akun sendiri tidak bisa diblokir.", "You cannot block your own account."));
  if (!before.active) throw new RuleError("inactive", both("Akun ini sudah dikeluarkan.", "This account has been removed."));
  if ((before.blockedAt !== null) === blocked) return;
  await db.transaction(async (tx) => {
    await tx.update(users).set({ blockedAt: blocked ? new Date() : null, updatedAt: new Date() }).where(eq(users.id, id));
    if (blocked) await deleteUserSessions(tx, id);
    await record(tx, viewer, blocked ? "memblokir akun {}" : "membuka blokir akun {}", [before.username], historyNote("Milik {}.", before.name));
  });
}

/**
 * Switching off signs the person out and frees the user ID for whoever takes over, while the history keeps the name.
 * Switching on gives the same user ID back, or the next free one.
 */
export async function setAccountActive(db: Db, viewer: Viewer, id: number, active: boolean): Promise<{ username: string }> {
  const before = await getAccountRow(db, viewer, id);
  if (id === viewer.id) throw new RuleError("self", both("Akun sendiri tidak bisa dikeluarkan.", "You cannot remove your own account."));
  if (before.active === active) return { username: before.username };
  const name = shownUsername(before.username);
  return db.transaction(async (tx) => {
    await lockUsernames(tx);
    let username = `nonaktif-${id}-${name}`;
    if (active) {
      const taken = await takenUsernames(tx);
      const places = before.level === "desa" ? await listDesa(tx, viewer) : await listKelompok(tx, viewer);
      const slug = places.find((p) => p.id === (before.level === "desa" ? before.desaId : before.kelompokId))?.slug;
      username = taken.has(name) ? nextUsername(before, slug, taken) : name;
    }
    await tx.update(users).set({ active, username, blockedAt: null, updatedAt: new Date() }).where(eq(users.id, id));
    if (!active) {
      await deleteUserSessions(tx, id);
      await clearFailures(tx, name);
    }
    await record(tx, viewer, active ? "mendaftarkan lagi akun {}" : "mengeluarkan akun {}", [active ? username : name], historyNote("Milik {}.", before.name));
    return { username };
  });
}

/** A new first password by the pattern. The person is signed out everywhere and asked to change it at the next login. */
export async function resetAccountPassword(db: Db, viewer: Viewer, id: number): Promise<Credentials> {
  const row = await getAccountRow(db, viewer, id);
  if (id === viewer.id) throw new RuleError("self", both("Ganti kata sandi sendiri lewat menu akun di kanan atas.", "Change your own password in the account menu at the top right."));
  if (!row.active) throw new RuleError("inactive", both("Daftarkan lagi dulu akunnya.", "Bring the account back first."));
  const place = (await listKelompok(db, viewer)).find((k) => k.id === row.kelompokId) ?? null;
  const { defaultPasswordPattern: pattern } = await getSettings(db);
  const ki = row.kelompokId === null ? undefined : (await kiNames(db)).get(row.kelompokId);
  const { password, note } = firstPassword(pattern, row, place, ki);
  await db.transaction(async (tx) => {
    await resetPassword(tx, viewer, id, password);
    await record(tx, viewer, "mengatur ulang kata sandi {}", [row.username]);
  });
  return { id, username: row.username, password, name: row.name, role: inBoth((t) => roleLabel(row, placeName(row), t)), note };
}

/** `Penerobos`, `Wakil KI` or `Admin` */
export const shortRole = (role: UserRole | null) => (role ? ROLE_LABEL[role].id : "Admin");
