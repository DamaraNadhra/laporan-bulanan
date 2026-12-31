import { like } from "drizzle-orm";
import { nextUsername } from "@/lib/accounts/username";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { currentPeriod, defaultDeadline } from "@/lib/data/periods";
import { uploadNotulen } from "@/lib/data/notulen";
import { changeReport, saveReport, type ReportPatch } from "@/lib/data/reports";
import { desa as desaTable, kelompok, users, type UserLevel, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { roleLabel } from "@/lib/labels";
import { textPdf } from "@/lib/notulen/pdf";
import type { Viewer } from "@/lib/permissions";
import type { ITEMS } from "@/lib/report/types";
import type { Signature } from "@/lib/report/signature";
import { getSettings, setSetting } from "@/lib/settings";
import { addMonths, currentMonth, monthKey, monthLabel, type Month } from "@/lib/time";

/** Every demo account has this password. Demo data is for trying the app out, never for a server people can reach. */
export const DEMO_PASSWORD = "contoh-saja";

/** The kelompok of Desa Timur, in the client's order. */
const KELOMPOK = [
  { slug: "sydney-1", name: "Sydney 1", timezone: "Australia/Sydney" },
  { slug: "sydney-2", name: "Sydney 2", timezone: "Australia/Sydney" },
  { slug: "brisbane", name: "Brisbane", timezone: "Australia/Brisbane" },
  { slug: "cairns", name: "Cairns", timezone: "Australia/Brisbane" },
  { slug: "hobart", name: "Hobart", timezone: "Australia/Hobart" },
  { slug: "wellington", name: "Wellington", timezone: "Pacific/Auckland" },
  { slug: "auckland", name: "Auckland", timezone: "Pacific/Auckland" },
  { slug: "rarotonga", name: "Rarotonga", timezone: "Pacific/Rarotonga" },
];

/** From the range Australia keeps free for films and books, so nobody has them. The other accounts show what happens without a number. */
const PHONES: Record<string, string> = {
  "penerobos-sydney1-a": "61491570006",
  "ki-sydney1": "61491570156",
  "penerobos-sydney2-a": "61491570157",
  "ki-sydney2": "61491570158",
  "penerobos-auckland-a": "61491570159",
  "ki-auckland": "61491570110",
  "wakilki-sydney1-a": "61491570313",
};

/** Every demo account's name starts with this. */
const DEMO_NAME = "Contoh ";

/** Throws when anyone could sign in with a demo account, because its password is in this repo. For a real server. */
export async function refuseDemoAccounts(db: Db) {
  const rows = await db
    .select({ username: users.username, passwordHash: users.passwordHash })
    .from(users)
    .where(like(users.name, `${DEMO_NAME}%`));
  // The demo accounts share one hash, so this checks one password, not one for every account.
  const byHash = new Map(rows.map((r) => [r.passwordHash, r.username]));
  for (const [hash, username] of byHash) {
    if (await verifyPassword(DEMO_PASSWORD, hash)) {
      throw new Error(`This database has demo accounts, such as ${username}. A real server does not run with them.`);
    }
  }
}

/** Made-up round figures. `size` is the total jamaah. */
function exampleReport(size: number, hadir: number): Required<Pick<ReportPatch, ItemPatchKeys>> {
  const rest = 100 - hadir;
  return {
    totalJamaah: size,
    hadirPct: hadir,
    terlambatPct: Math.round(rest * 0.3),
    izinPct: Math.round(rest * 0.5),
    tanpaKeteranganPct: rest - Math.round(rest * 0.3) - Math.round(rest * 0.5),
    absensiRemarks: null,
    wajibInfaq: Math.round(size * 0.8),
    infaqPct: 90,
    dewasaLaki: Math.round(size * 0.35),
    dewasaWanita: Math.round(size * 0.35),
    generus: Math.round(size * 0.2),
    balita: Math.round(size * 0.1),
    pembangunan: { none: false, points: ["Contoh: rak buku baru sudah dipasang.", "Contoh: cat ruang belajar selesai."] },
    kendala: { none: false, points: ["Contoh: pemanas ruangan perlu diperbaiki."] },
    usulan: { none: true, points: [] },
  };
}
/** Loops from left to right, different for every kelompok. */
function exampleSignature(n: number): Signature {
  const loops = 3 + (n % 3);
  const word = Array.from({ length: 60 }, (_, i) => {
    const turn = (i / 59) * loops * 2 * Math.PI;
    return [150 + i * 9 + Math.sin(turn) * 45, 260 - Math.cos(turn + n) * (120 - i) + (n % 2 ? i : -i)];
  });
  return [word.flat().map(Math.round), [140 + n * 5, 380, 420, 350 + n * 3, 780, 370]];
}

type ItemPatchKeys = Exclude<keyof ReportPatch, "infaqRemarks" | "sensusRemarks" | "lainnya">;
type RequiredItem = (typeof ITEMS)[number];

const ITEM_FIELDS: Record<RequiredItem, ItemPatchKeys[]> = {
  absensi: ["totalJamaah", "hadirPct", "terlambatPct", "izinPct", "tanpaKeteranganPct", "absensiRemarks"],
  infaq: ["wajibInfaq", "infaqPct"],
  sensus: ["dewasaLaki", "dewasaWanita", "generus", "balita"],
  pembangunan: ["pembangunan"],
  kendala: ["kendala"],
  usulan: ["usulan"],
};

const pick = (report: ReportPatch, items: readonly RequiredItem[]): ReportPatch =>
  Object.fromEntries(items.flatMap((i) => ITEM_FIELDS[i]).map((f) => [f, report[f]]));

/**
 * Fills an empty database with one desa of eight kelompok, an account for every role, six months of reports, and some notulen.
 * The reports show how one looks half filled in, with the KI, returned, approved, late, and closed.
 */
export async function seedIfEmpty(db: Db, now = new Date()): Promise<boolean> {
  if ((await db.select({ id: users.id }).from(users).limit(1)).length) return false;
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const [place] = await db.insert(desaTable).values({ slug: "desa-timur", name: "Desa Timur" }).returning();
  if (!place) throw new Error("Seed failed");

  const usernames = new Set<string>();
  const addUser = async (level: UserLevel, role: UserRole | null, k?: { id: number; name: string; slug: string }): Promise<Viewer> => {
    const username = nextUsername({ level, role }, (k ?? place).slug, usernames);
    usernames.add(username);
    const [user] = await db
      .insert(users)
      .values({
        username,
        name: `${DEMO_NAME}${roleLabel({ level, role }, k?.name ?? place.name)}`,
        level,
        role,
        kelompokId: k?.id ?? null,
        desaId: level === "desa" ? place.id : null,
        phone: PHONES[username] ?? null,
        passwordHash,
        // One account shows the question asked at the first login.
        mustChangePassword: username === "ku-auckland",
      })
      .returning();
    if (!user) throw new Error("Seed failed");
    return { ...user, desaId: level === "admin" ? null : place.id };
  };

  const admin = await addUser("admin", null);
  const desa = await addUser("desa", "pengurus");
  for (const role of ["ki", "wakil_ki", "ku", "pku", "penerobos"] as const) await addUser("desa", role);

  const team = new Map<string, { id: number; penerobos: Viewer; ki: Viewer; wakil?: Viewer }>();
  for (const [sortOrder, values] of KELOMPOK.entries()) {
    const [k] = await db.insert(kelompok).values({ ...values, desaId: place.id, sortOrder }).returning();
    if (!k) throw new Error("Seed failed");
    const penerobos = await addUser("kelompok", "penerobos", k);
    const ki = await addUser("kelompok", "ki", k);
    await addUser("kelompok", "ku", k);
    const wakil = k.slug === "sydney-1" || k.slug === "hobart" ? await addUser("kelompok", "wakil_ki", k) : undefined;
    if (k.slug === "sydney-1") for (const role of ["pku", "pengurus"] as const) await addUser("kelompok", role, k);
    team.set(k.slug, { id: k.id, penerobos, ki, wakil });
  }

  // Start five months back, so there is something to compare with and the graphs have a line to follow.
  await setSetting(db, admin, "firstMonth", monthKey(addMonths(currentMonth(now), -6)));
  const current = await currentPeriod(db, now);
  if (!current) throw new Error("Seed failed");
  await setSetting(db, admin, "firstMonth", monthKey(addMonths(current, -5)));

  /** Sends a report, then the KI approves it, returns it with a note, or has yet to look. */
  const send = async (slug: string, month: Month, report: ReportPatch, at: Date, ki: "approves" | "wakil approves" | "waits" | { note: string }) => {
    const t = team.get(slug);
    if (!t) return;
    const ref = { kelompokId: t.id, month };
    await saveReport(db, t.penerobos, ref, report, at);
    const sent = await changeReport(db, t.penerobos, ref, { type: "submit" }, { now: at });
    if (ki === "wakil approves" && t.wakil) await changeReport(db, t.penerobos, ref, { type: "pass_on", to: t.wakil.id }, { now: at });
    if (ki === "approves" || ki === "wakil approves") await changeReport(db, (ki === "wakil approves" && t.wakil) || t.ki, ref, { type: "approve", revision: sent.revision, signature: exampleSignature(t.id) }, { now: at });
    else if (ki !== "waits") await changeReport(db, t.ki, ref, { type: "return", revision: sent.revision, note: ki.note }, { now: at });
  };
  const fill = async (slug: string, items: readonly RequiredItem[], report: ReportPatch, month: Month = current) => {
    const t = team.get(slug);
    if (t) await saveReport(db, t.penerobos, { kelompokId: t.id, month }, pick(report, items), now);
  };

  const sizes = { "sydney-1": 100, "sydney-2": 80, brisbane: 60, cairns: 40, hobart: 30, wellington: 45, auckland: 50, rarotonga: 25 };
  const settings = await getSettings(db);
  // Smaller the longer ago, with one month that stands out in the graphs.
  for (const [back, hadir] of [[5, 71], [4, 62], [3, 74], [2, 78], [1, 79]] as const) {
    const month = addMonths(current, -back);
    const twoDaysEarly = new Date(defaultDeadline(month, settings).getTime() - 2 * 86_400_000);
    for (const [slug, size] of Object.entries(sizes)) {
      // Auckland never sent the last two: one month has closed, the other is late and can still be sent.
      if (slug === "auckland" && back <= 2) continue;
      const infaqPct = 90 - 2 * Math.max(0, back - 2);
      await send(slug, month, { ...exampleReport(size - back, hadir), infaqPct }, twoDaysEarly, "approves");
    }
  }
  await fill("auckland", ["absensi", "infaq", "sensus"], exampleReport(49, 79), addMonths(current, -1));

  await send("sydney-1", current, exampleReport(100, 80), now, "waits");
  // Unless the month has only just begun.
  const yesterday = new Date(Math.max(now.getTime() - 86_400_000, current.opensAt.getTime()));
  await send("hobart", current, exampleReport(30, 85), yesterday, "wakil approves");
  await send("wellington", current, exampleReport(45, 82), yesterday, "approves");
  // A sharp drop, so the "Coba cek lagi" warning has an example.
  await send(
    "sydney-2",
    current,
    { ...exampleReport(80, 50), izinPct: 20, absensiRemarks: "Contoh: banyak yang mudik.", lainnya: { none: false, points: ["Contoh: khotbah bulan ini sudah sampai bab tiga."] } },
    yesterday,
    "approves",
  );
  await send("cairns", current, exampleReport(40, 80), now, { note: "Contoh: tolong cek lagi jumlah balita." });
  await fill("brisbane", ["absensi", "infaq", "sensus", "pembangunan"], exampleReport(60, 80));
  await fill("auckland", ["sensus", "pembangunan"], exampleReport(50, 80));

  const last = addMonths(current, -1);
  for (const n of [
    { type: "pleno_desa_kelompok", ...addMonths(current, -2), title: "Contoh: pleno awal bulan" },
    { type: "pleno_desa_kelompok", ...last, title: "Contoh: pleno awal bulan" },
    { type: "4s_desa", ...last, title: "Contoh: persiapan pengajian gabungan" },
    { type: "pleno_daerah_desa", ...last, title: "Contoh: pleno daerah" },
  ] as const) {
    const bytes = textPdf([n.title, monthLabel(n), "Isi notulen ini hanya contoh."]);
    await uploadNotulen(db, desa, n, { name: "contoh.pdf", bytes });
  }
  return true;
}
