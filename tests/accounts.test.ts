import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { readPaste } from "@/lib/accounts/paste";
import { parsePhone } from "@/lib/accounts/phone";
import { nextUsername } from "@/lib/accounts/username";
import { logIn } from "@/lib/auth/login";
import { fillPattern, unknownFields } from "@/lib/auth/password-pattern";
import { createSession, readSession } from "@/lib/auth/session";
import {
  checkPaste,
  createAccounts,
  createFromPaste,
  getAccountRow,
  listAccounts,
  resetAccountPassword,
  setAccountActive,
  updateAccount,
  type AccountInput,
} from "@/lib/data/accounts";
import { listHistory } from "@/lib/data/history";
import { createKelompok, deleteKelompok, listKelompok, moveKelompok, slugify, updateKelompok } from "@/lib/data/kelompok";
import { setPasswordPattern } from "@/lib/data/settings";
import { adminEvents, users, type UserRole } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { testWorld } from "./helpers";

let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
});

const person = (part: Partial<AccountInput> = {}): AccountInput => ({
  level: "kelompok",
  role: "pengurus",
  kelompokId: w.satu.id,
  name: "Orang Contoh",
  phone: "",
  ...part,
});
const signIn = (login: string, password: string) => logIn(w.db, { login, password, ip: "x", userAgent: null });

describe("user IDs", () => {
  it("say the role and the place, without the dashes of the place", () => {
    const none = new Set<string>();
    const next = (role: UserRole, slug: string) => nextUsername({ level: "kelompok", role }, slug, none);
    expect(next("ki", "sydney-1")).toBe("ki-sydney1");
    expect(next("ku", "cairns")).toBe("ku-cairns");
    expect(next("pku", "gold-coast")).toBe("pku-goldcoast");
    expect(nextUsername({ level: "desa", role: "ku" }, "desa-timur", none)).toBe("ku-desatimur");
    expect(nextUsername({ level: "desa", role: "wakil_ki" }, "desa-timur", none)).toBe("wakilki-desatimur-a");
    expect(nextUsername({ level: "admin", role: null }, null, none)).toBe("admin");
  });

  it("have a letter from the first for penerobos and Wakil KI, and from the second person on for the others", () => {
    const three = (role: UserRole) => {
      const taken = new Set<string>();
      for (let n = 0; n < 3; n++) taken.add(nextUsername({ level: "kelompok", role }, "sydney-1", taken));
      return [...taken];
    };
    expect(three("penerobos")).toEqual(["penerobos-sydney1-a", "penerobos-sydney1-b", "penerobos-sydney1-c"]);
    expect(three("wakil_ki")).toEqual(["wakilki-sydney1-a", "wakilki-sydney1-b", "wakilki-sydney1-c"]);
    for (const role of ["ki", "ku", "pku", "pengurus"] as const) expect(three(role)).toEqual([`${role}-sydney1`, `${role}-sydney1-b`, `${role}-sydney1-c`]);
  });
});

it("reads phone numbers by country and refuses ones that do not fit", () => {
  expect(parsePhone("0400 000 000", "61")).toBe("61400000000");
  expect(parsePhone("400000000", "61")).toBe("61400000000");
  expect(parsePhone("021 000 0000", "64")).toBe("64210000000");
  expect(parsePhone("+62 812 0000 0000", "61")).toBe("6281200000000");
  // An Indonesian number without its country code would become a wrong Australian one.
  expect(parsePhone("0812 0000 0000", "61")).toBeNull();
  expect(parsePhone("0400 000", "61")).toBeNull();
  expect(parsePhone("abc", "61")).toBeNull();
});

describe("password pattern", () => {
  it("is filled from the account, and says what is missing", () => {
    expect(fillPattern("{ki}-{peran}7", { ki: "Contoh Imam", peran: "ku" })).toEqual({ text: "contohimam-ku7", missing: [] });
    expect(fillPattern("{ki}7", {}).missing).toEqual(["ki"]);
    expect(unknownFields("{ki}{imam}x{")).toEqual(["{imam}", "{"]);
  });

  it("keeps capitals when the field is written with them, inside a phrase of any case", () => {
    const from = { ki: "contoh  IMAM", nama: "Budi Contoh", kelompok: "Sydney 1", peran: "ku" };
    expect(fillPattern("BukuTamu{Nama KI}42!", from)).toEqual({ text: "BukuTamuContohImam42!", missing: [] });
    expect(fillPattern("BukuTamu{nama ki}42!", from).text).toBe("BukuTamucontohimam42!");
    expect(fillPattern("{Nama}{Kelompok}{Peran}", from).text).toBe("BudiContohSydney1Ku");
    expect(fillPattern("{KI}{ki}", from).text).toBe("ContohImamcontohimam");
    expect(fillPattern("{Nama KI}9", { ki: " " }).missing).toEqual(["ki"]);
    expect(unknownFields("{Nama KI}{nama ki}{Nama}{NAMA}{nama KI}")).toEqual(["{NAMA}", "{nama KI}"]);
  });

  it("gives an account a password with the KI's name in capitals, or a random one without a KI", async () => {
    await setPasswordPattern(w.db, w.admin, "BukuTamu{Nama KI}42!");
    await w.db.update(users).set({ name: "Contoh Imam" }).where(eq(users.id, w.ki.id));
    const [satu] = await createAccounts(w.db, w.admin, [person()]);
    expect(satu).toMatchObject({ password: "BukuTamuContohImam42!", note: null });
    expect(await signIn("pengurus-satu", "BukuTamuContohImam42!")).toMatchObject({ ok: true });
    expect(await signIn("pengurus-satu", "bukutamucontohimam42!")).toMatchObject({ ok: false });
    const [desa] = await createAccounts(w.db, w.admin, [person({ level: "desa", role: "ku", kelompokId: null })]);
    expect(desa?.password).toMatch(/^\w{4}-\w{4}-\w{4}$/);
    expect(desa?.note?.id).toContain("acak");
  });

  it("is used for new accounts, with a random password when the KI is unknown and always for admin", async () => {
    await setPasswordPattern(w.db, w.admin, "{ki}-contoh-9");
    const [satu] = await createAccounts(w.db, w.admin, [person()]);
    expect(satu).toMatchObject({ username: "pengurus-satu", password: "imam-satu-contoh-9", note: null });
    expect(await signIn("pengurus-satu", "imam-satu-contoh-9")).toMatchObject({ ok: true });

    const [desa] = await createAccounts(w.db, w.admin, [person({ level: "desa", role: "ku", kelompokId: null })]);
    expect(desa?.password).toMatch(/^\w{4}-\w{4}-\w{4}$/);
    expect(desa?.note?.id).toContain("acak");
    const [admin] = await createAccounts(w.db, w.admin, [person({ level: "admin", role: null, kelompokId: null })]);
    expect(admin?.username).toBe("admin-b");
    expect(admin?.password).toMatch(/^\w{4}-\w{4}-\w{4}$/);
  });

  it("can be cleared again", async () => {
    await setPasswordPattern(w.db, w.admin, "contoh{nama}");
    await setPasswordPattern(w.db, w.admin, "");
    expect((await getSettings(w.db)).defaultPasswordPattern).toBeNull();
  });

  it("refuses fields it does not know", async () => {
    await expect(setPasswordPattern(w.db, w.admin, "{imam}1")).rejects.toThrow("{imam}");
  });
});

describe("accounts", () => {
  it("cannot be seen or changed by anyone but admin", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
      await expect(listAccounts(w.db, viewer)).rejects.toThrow(ForbiddenError);
      await expect(getAccountRow(w.db, viewer, w.ki.id)).rejects.toThrow(ForbiddenError);
      await expect(createAccounts(w.db, viewer, [person()])).rejects.toThrow(ForbiddenError);
      await expect(updateAccount(w.db, viewer, w.ki.id, person())).rejects.toThrow(ForbiddenError);
      await expect(setAccountActive(w.db, viewer, w.ki.id, false)).rejects.toThrow(ForbiddenError);
      await expect(resetAccountPassword(w.db, viewer, w.ki.id)).rejects.toThrow(ForbiddenError);
      await expect(checkPaste(w.db, viewer, "Satu, KU, Nama,")).rejects.toThrow(ForbiddenError);
      await expect(createFromPaste(w.db, viewer, "Satu, KU, Nama,")).rejects.toThrow(ForbiddenError);
      await expect(listHistory(w.db, viewer)).rejects.toThrow(ForbiddenError);
    }
  });

  it("are refused when role and place do not fit", async () => {
    await expect(createAccounts(w.db, w.admin, [person({ level: "desa", role: null, kelompokId: null })])).rejects.toThrow("peran");
    await expect(createAccounts(w.db, w.admin, [person({ role: null })])).rejects.toThrow("peran");
    await expect(createAccounts(w.db, w.admin, [person({ kelompokId: 999 })])).rejects.toThrow("kelompok");
    await expect(createAccounts(w.db, w.admin, [person({ name: "  " })])).rejects.toThrow("nama");
    await expect(createAccounts(w.db, w.admin, [person({ phone: "123" })])).rejects.toThrow("Nomor HP");
  });

  it("get a new user ID with a new role", async () => {
    expect(await updateAccount(w.db, w.admin, w.ku.id, person({ role: "ki", name: "Baru" }))).toEqual({ username: "ki-satu" });
    expect(await updateAccount(w.db, w.admin, w.ku.id, person({ role: "ki", name: "Baru Lagi" }))).toEqual({ username: "ki-satu" });
    await expect(updateAccount(w.db, w.admin, w.admin.id, person())).rejects.toThrow("sendiri");
  });

  it("switched off: signed out, cannot sign in, and the user ID is free for the next person", async () => {
    const [old] = await createAccounts(w.db, w.admin, [person({ name: "Lama" })]);
    if (!old) throw new Error("no account");
    const { token } = await createSession(w.db, old.id, null);
    expect(await readSession(w.db, token)).not.toBeNull();
    await setAccountActive(w.db, w.admin, old.id, false);
    expect(await readSession(w.db, token)).toBeNull();
    expect(await signIn("pengurus-satu", old.password)).toMatchObject({ ok: false });

    const [next] = await createAccounts(w.db, w.admin, [person({ name: "Pengganti" })]);
    expect(next?.username).toBe("pengurus-satu");
    expect(await setAccountActive(w.db, w.admin, old.id, true)).toEqual({ username: "pengurus-satu-b" });
    expect(await signIn("pengurus-satu-b", old.password)).toMatchObject({ ok: true });
    await expect(setAccountActive(w.db, w.admin, w.admin.id, false)).rejects.toThrow("sendiri");
  });

  it("reset: the old password and sessions stop working", async () => {
    const [made] = await createAccounts(w.db, w.admin, [person()]);
    if (!made) throw new Error("no account");
    const { token } = await createSession(w.db, made.id, null);
    const reset = await resetAccountPassword(w.db, w.admin, made.id);
    expect(reset.password).not.toBe(made.password);
    expect(await readSession(w.db, token)).toBeNull();
    expect(await signIn(made.username, made.password)).toMatchObject({ ok: false });
    expect(await signIn(made.username, reset.password)).toMatchObject({ ok: true });
  });

  it("leave a history without passwords or phone numbers", async () => {
    const [made] = await createAccounts(w.db, w.admin, [person({ phone: "0400 000 000" })]);
    if (!made) throw new Error("no account");
    const reset = await resetAccountPassword(w.db, w.admin, made.id);
    await setPasswordPattern(w.db, w.admin, "rahasia-{nama}");
    const text = JSON.stringify(await w.db.select().from(adminEvents));
    expect(text).toContain("membuat akun pengurus-satu");
    for (const secret of [made.password, reset.password, "rahasia", "400000000"]) expect(text).not.toContain(secret);
    expect((await listHistory(w.db, w.admin)).entries).toHaveLength(3);
  });
});

describe("a pasted list", () => {
  const context = () => ({
    kelompok: [
      { id: 1, slug: "sydney-1", name: "Sydney 1", timezone: "Australia/Sydney" },
      { id: 2, slug: "auckland", name: "Auckland", timezone: "Pacific/Auckland" },
    ],
    accounts: [
      {
        username: "ki-sydney1",
        name: "Imam Lama",
        level: "kelompok" as const,
        role: "ki" as const,
        kelompokId: 1,
        phone: "61400000001",
        active: true,
      },
    ],
  });

  it("reads tabs, semicolons and commas, skips the header and empty lines", () => {
    const rows = readPaste(
      "Kelompok\tPeran\tNama\tNo HP\nsydney 1\tPenerobos\tOrang Satu\t400000000\n\nAuckland;KI;Orang Dua;021 000 0000\nDesa, KU, Orang Tiga,",
      context(),
    );
    expect(rows.map((r) => [r.line, r.username, r.phone, r.errors])).toEqual([
      [2, "penerobos-sydney1-a", "61400000000", []],
      [4, "ki-auckland", "64210000000", []],
      [5, "ku-desa", null, []],
    ]);
  });

  it("says what is wrong with each row", () => {
    const rows = readPaste(
      [
        "Melbourne, KU, Orang,",
        "Sydney 1, ketua, Orang,",
        "Desa, imam besar, Orang,",
        "Sydney 1, KU, , 0400000000",
        "Sydney 1, KU, Orang, 12",
        "Sydney 1, KI, imam lama,",
        "Sydney 1, KU, Orang, 0400000000, lagi",
      ].join("\n"),
      context(),
    );
    expect(rows.map((r) => r.errors.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(rows.every((r) => r.username === null)).toBe(true);
    expect(rows[5]?.errors[0]).toContain("Sudah ada");
  });

  it("notes a second KI, a shared number and a missing one, and spots a row pasted twice", () => {
    const rows = readPaste("Sydney 1, KI, Imam Baru, 0400000001\nSydney 1, penerobos, Orang,\nSydney 1, penerobos, orang,", context());
    expect(rows[0]).toMatchObject({ username: "ki-sydney1-b", errors: [] });
    expect(rows[0]?.notes).toHaveLength(2);
    expect(rows[1]?.notes).toHaveLength(1);
    expect(rows[2]?.errors).toEqual(["Sudah ada di baris 2."]);
  });

  it("makes every account or none, using a KI from the same list for the pattern", async () => {
    await setPasswordPattern(w.db, w.admin, "{ki}-contoh-9");
    const before = (await w.db.select().from(users)).length;
    await expect(createFromPaste(w.db, w.admin, "Tiga, KU, Orang,\nSatu, KU, Orang Baik,")).rejects.toThrow("baris yang salah");
    expect(await w.db.select().from(users)).toHaveLength(before);

    await createKelompok(w.db, w.admin, { name: "Tiga", timezone: "Australia/Perth" });
    const made = await createFromPaste(w.db, w.admin, "Tiga, penerobos, Orang, 0400000000\nTiga, KI, Imam Tiga, 0400000009");
    expect(made.map((m) => [m.username, m.password])).toEqual([
      ["penerobos-tiga-a", "imamtiga-contoh-9"],
      ["ki-tiga", "imamtiga-contoh-9"],
    ]);
    expect(await signIn("0400 000 000", "imamtiga-contoh-9")).toMatchObject({ ok: true });
    const [row] = await w.db.select().from(users).where(eq(users.username, "penerobos-tiga-a"));
    expect(row).toMatchObject({ phone: "61400000000", mustChangePassword: true });
  });
});

describe("kelompok", () => {
  const zone = "Australia/Sydney";

  it("can be added, renamed and ordered by admin only", async () => {
    for (const viewer of [w.penerobos, w.ki, w.desa]) {
      await expect(createKelompok(w.db, viewer, { name: "Tiga", timezone: zone })).rejects.toThrow(ForbiddenError);
      await expect(updateKelompok(w.db, viewer, w.satu.id, { name: "Tiga", timezone: zone })).rejects.toThrow(ForbiddenError);
      await expect(moveKelompok(w.db, viewer, w.satu.id, 1)).rejects.toThrow(ForbiddenError);
      await expect(deleteKelompok(w.db, viewer, w.satu.id)).rejects.toThrow(ForbiddenError);
    }
    const tiga = await createKelompok(w.db, w.admin, { name: " Gold  Coast ", timezone: "Australia/Brisbane" });
    expect(tiga).toMatchObject({ name: "Gold Coast", slug: "gold-coast" });
    await moveKelompok(w.db, w.admin, tiga.id, -1);
    expect((await listKelompok(w.db, w.admin)).map((k) => k.slug)).toEqual(["satu", "gold-coast", "dua"]);
    await moveKelompok(w.db, w.admin, w.satu.id, -1);
    expect((await listKelompok(w.db, w.admin)).map((k) => k.slug)).toEqual(["satu", "gold-coast", "dua"]);
  });

  it("keeps its user IDs and links after a rename, unless nothing uses it yet", async () => {
    expect(await updateKelompok(w.db, w.admin, w.satu.id, { name: "Satu Baru", timezone: zone })).toMatchObject({ slug: "satu" });
    const typo = await createKelompok(w.db, w.admin, { name: "Pert", timezone: "Australia/Perth" });
    expect(await updateKelompok(w.db, w.admin, typo.id, { name: "Perth", timezone: "Australia/Perth" })).toMatchObject({ slug: "perth" });
    await deleteKelompok(w.db, w.admin, typo.id);
    await expect(deleteKelompok(w.db, w.admin, w.satu.id)).rejects.toThrow("tidak bisa dihapus");
  });

  it("refuses double, reserved and empty names, and unknown time zones", async () => {
    for (const name of ["satu", "SATU", "Desa", "baru", " ", "!!"]) {
      await expect(createKelompok(w.db, w.admin, { name, timezone: zone })).rejects.toThrow();
    }
    await expect(createKelompok(w.db, w.admin, { name: "Tiga", timezone: "Mars/Base" })).rejects.toThrow("zona waktu");
    await expect(updateKelompok(w.db, w.admin, w.satu.id, { name: "Dua", timezone: zone })).rejects.toThrow("Dua");
    await expect(updateKelompok(w.db, w.admin, 999, { name: "Tiga", timezone: zone })).rejects.toThrow(NotFoundError);
    expect(slugify("Köln & Sydney 1")).toBe("koln-sydney-1");
  });
});
