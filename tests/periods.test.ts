import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { listAttention, reopenReport } from "@/lib/data/admin-home";
import { listHistory } from "@/lib/data/history";
import {
  closeMonth,
  closingTime,
  currentPeriod,
  firstMonthText,
  getAdminPeriod,
  getPeriod,
  listAdminPeriods,
  listOpenPeriods,
  reopenMonth,
  setDeadline,
  setDefaultDeadline,
  setFirstMonth,
} from "@/lib/data/periods";
import { changeReport, getReport, listReportEvents, saveReport } from "@/lib/data/reports";
import { setWhatsappSending } from "@/lib/data/settings";
import { kelompok } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { fromInputs, SYDNEY, toInputs } from "@/lib/time";
import { COMPLETE, SIGNATURE, testWorld } from "./helpers";

const march = { year: 2027, month: 3 };
const february = { year: 2027, month: 2 };
/** 20 March 2027: February's deadline (7 March) has passed, March's is 7 April. */
const now = new Date("2027-03-20T00:00:00Z");
const at = (date: string, time = "12:00") => fromInputs(date, time, SYDNEY) ?? new Date(Number.NaN);
let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
});

it("converts between moments and form inputs in Sydney time, also around daylight saving", () => {
  for (const [date, time] of [["2027-01-07", "23:59"], ["2027-04-04", "12:00"], ["2027-07-01", "00:00"]] as const) {
    expect(toInputs(at(date, time), SYDNEY)).toEqual({ date, time });
  }
  expect(at("2027-01-07", "23:59").toISOString()).toBe("2027-01-07T12:59:00.000Z");
  for (const [date, time] of [["2027-02-30", "10:00"], ["", "10:00"], ["2027-01-07", ""], ["2027-01-07", "25:00"]] as const) {
    expect(fromInputs(date, time, SYDNEY)).toBeNull();
  }
});

it("only admin changes months", async () => {
  for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
    await expect(setDeadline(w.db, viewer, march, at("2027-04-10"), now)).rejects.toThrow(ForbiddenError);
    await expect(closeMonth(w.db, viewer, march, now)).rejects.toThrow(ForbiddenError);
    await expect(reopenMonth(w.db, viewer, february, at("2027-03-30"), now)).rejects.toThrow(ForbiddenError);
    await expect(setFirstMonth(w.db, viewer, march, now)).rejects.toThrow(ForbiddenError);
    await expect(setDefaultDeadline(w.db, viewer, { deadlineDay: 5, deadlineTime: "20:00" }, now)).rejects.toThrow(ForbiddenError);
    await expect(listAdminPeriods(w.db, viewer, now)).rejects.toThrow(ForbiddenError);
    await expect(listAttention(w.db, viewer, now)).rejects.toThrow(ForbiddenError);
    await expect(setWhatsappSending(w.db, viewer, true)).rejects.toThrow(ForbiddenError);
  }
  expect((await getSettings(w.db)).whatsappSending).toBe(false);
});

describe("deadline", () => {
  it("moves, and the month before closes with it", async () => {
    expect((await getAdminPeriod(w.db, w.admin, march, now)).isDefault).toBe(true);
    await setDeadline(w.db, w.admin, march, at("2027-04-04", "20:00"), now);
    expect(await getAdminPeriod(w.db, w.admin, march, now)).toMatchObject({ deadlineAt: at("2027-04-04", "20:00"), isDefault: false });
    expect((await getPeriod(w.db, february, now)).closesAt).toEqual(at("2027-04-04", "20:00"));
  });

  it("stays in the future and between its neighbours", async () => {
    await expect(setDeadline(w.db, w.admin, march, at("2027-03-19"), now)).rejects.toThrow("akan datang");
    await expect(setDeadline(w.db, w.admin, march, at("2027-05-08"), now)).rejects.toThrow("April 2027");
    await expect(setDeadline(w.db, w.admin, { year: 2027, month: 5 }, at("2027-05-01", "00:00"), now)).rejects.toThrow("Mei 2027");
    await expect(setDeadline(w.db, w.admin, { year: 2027, month: 4 }, at("2027-04-06"), now)).rejects.toThrow("Maret 2027");
  });

  it("default reaches months nobody changed, and leaves the others", async () => {
    await setDeadline(w.db, w.admin, march, at("2027-04-04"), now);
    await getPeriod(w.db, { year: 2027, month: 4 }, now);
    await setDefaultDeadline(w.db, w.admin, { deadlineDay: 10, deadlineTime: "20:00" }, now);
    expect((await getPeriod(w.db, march, now)).deadlineAt).toEqual(at("2027-04-04"));
    expect((await getPeriod(w.db, { year: 2027, month: 4 }, now)).deadlineAt).toEqual(at("2027-05-10", "20:00"));
    expect((await getPeriod(w.db, { year: 2027, month: 6 }, now)).deadlineAt).toEqual(at("2027-07-10", "20:00"));
  });
});

describe("closing and reopening a month", () => {
  const ref = (month: typeof march) => ({ kelompokId: w.satu.id, month });

  it("stops editing at once and starts it again", async () => {
    await saveReport(w.db, w.penerobos, ref(march), { totalJamaah: 5 }, now);
    await closeMonth(w.db, w.admin, march, now);
    await expect(saveReport(w.db, w.penerobos, ref(march), { totalJamaah: 6 }, now)).rejects.toThrow("ditutup");
    await expect(closeMonth(w.db, w.admin, march, now)).rejects.toThrow("sudah ditutup");
    // March's successor is not due yet, so no date is needed.
    await reopenMonth(w.db, w.admin, march, null, now);
    await expect(saveReport(w.db, w.penerobos, ref(march), { totalJamaah: 6 }, now)).resolves.toBeTruthy();
    await expect(reopenMonth(w.db, w.admin, march, null, now)).rejects.toThrow("masih dibuka");
    await expect(closeMonth(w.db, w.admin, { year: 2027, month: 5 }, now)).rejects.toThrow("belum dimulai");
  });

  it("needs a date for a month that closed by itself, and closes again then", async () => {
    const january = { year: 2027, month: 1 };
    await expect(saveReport(w.db, w.penerobos, ref(january), { totalJamaah: 5 }, now)).rejects.toThrow("ditutup");
    await expect(reopenMonth(w.db, w.admin, january, null, now)).rejects.toThrow("sampai kapan");
    await expect(reopenMonth(w.db, w.admin, january, at("2027-03-01"), now)).rejects.toThrow("sampai kapan");
    await reopenMonth(w.db, w.admin, january, at("2027-03-27", "23:59"), now);
    await expect(saveReport(w.db, w.penerobos, ref(january), { totalJamaah: 5 }, now)).resolves.toMatchObject({ state: "draft" });
    expect((await listOpenPeriods(w.db, now)).map((p) => p.key)).toEqual(["2027-01", "2027-02", "2027-03"]);
    expect((await currentPeriod(w.db, now))?.key).toBe("2027-03");
    const later = new Date("2027-03-28T00:00:00Z");
    expect((await getReport(w.db, w.penerobos, ref(january), later)).state).toBe("closed");
  });

  it("lists a reopened month older than the usual three", async () => {
    const late = new Date("2027-06-20T00:00:00Z");
    await setFirstMonth(w.db, w.admin, { year: 2026, month: 12 }, late);
    await reopenMonth(w.db, w.admin, { year: 2026, month: 12 }, at("2027-06-30"), late);
    expect((await listOpenPeriods(w.db, late)).map((p) => p.key)).toEqual(["2026-12", "2027-05", "2027-06"]);
  });

  it("works out the closing time from all three", () => {
    const [early, next, extended] = [at("2027-03-01"), at("2027-04-07"), at("2027-05-01")];
    expect(closingTime({ closedAt: null, openUntil: null }, next)).toEqual(next);
    expect(closingTime({ closedAt: early, openUntil: null }, next)).toEqual(early);
    expect(closingTime({ closedAt: null, openUntil: extended }, next)).toEqual(extended);
    expect(closingTime({ closedAt: null, openUntil: early }, next)).toEqual(next);
    expect(closingTime({ closedAt: at("2027-04-20"), openUntil: extended }, next)).toEqual(at("2027-04-20"));
  });
});

it("starts with January 2027 on a new server, and says so before then", async () => {
  const december = new Date("2026-12-28T00:00:00Z");
  expect(await listOpenPeriods(w.db, december)).toEqual([]);
  expect(await currentPeriod(w.db, december)).toBeNull();
  expect(await listAttention(w.db, w.admin, december)).toEqual([expect.objectContaining({ kind: "no_phone" })]);
  expect(await firstMonthText(w.db, december)).toBe("Januari 2027 bisa diisi mulai Jumat 1 Januari, 00.00 waktu Sydney.");
  const january = new Date("2026-12-31T13:00:00Z");
  expect((await listOpenPeriods(w.db, january)).map((p) => p.key)).toEqual(["2027-01"]);
  expect(await firstMonthText(w.db, january)).toBeNull();
  const months = await listAdminPeriods(w.db, w.admin, december);
  expect(months.map((p) => [p.key, p.isFirst])).toEqual([["2027-02", false], ["2027-01", true]]);
});

it("hides months before the first one", async () => {
  await setFirstMonth(w.db, w.admin, march, now);
  await expect(getPeriod(w.db, february, now)).rejects.toThrow(NotFoundError);
  expect((await listAdminPeriods(w.db, w.admin, now)).map((p) => p.key)).toEqual(["2027-05", "2027-04", "2027-03"]);
  await expect(setFirstMonth(w.db, w.admin, { year: 2029, month: 1 }, now)).rejects.toThrow("setahun");
});

describe("reopening one report", () => {
  it("needs a reason, keeps it in the history, and asks the KI again", async () => {
    const ref = { kelompokId: w.satu.id, month: february };
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now });
    const later = new Date("2027-06-01T00:00:00Z");

    await expect(reopenReport(w.db, w.admin, ref, "  ", later)).rejects.toThrow("alasannya");
    for (const viewer of [w.penerobos, w.ki, w.desa]) await expect(reopenReport(w.db, viewer, ref, "x", later)).rejects.toThrow(ForbiddenError);
    expect((await reopenReport(w.db, w.admin, ref, "Salah ketik", later)).state).toBe("reopened");
    expect((await getReport(w.db, w.desa, ref, later)).figures).toBeNull();
    expect((await listReportEvents(w.db, w.penerobos, ref, later)).at(-1)).toMatchObject({ type: "reopened", note: "Salah ketik" });
    expect((await listHistory(w.db, w.admin)).entries[0]).toMatchObject({ what: "membuka lagi laporan Satu Februari 2027", note: "Salah ketik" });
    expect((await listAttention(w.db, w.admin, later)).map((a) => a.kind)).toContain("reopened");
    await expect(changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: later })).resolves.toMatchObject({ state: "submitted" });
  });
});

it("lists what needs attention", async () => {
  await saveReport(w.db, w.penerobos, { kelompokId: w.satu.id, month: march }, COMPLETE, now);
  await changeReport(w.db, w.penerobos, { kelompokId: w.satu.id, month: march }, { type: "submit" }, { now });
  const soon = await listAttention(w.db, w.admin, now);
  expect(soon.map((a) => a.kind)).toEqual(["late", "no_phone"]);
  expect(soon[0]).toMatchObject({ period: { key: "2027-02" }, reports: [{ kelompok: { slug: "satu" } }, { kelompok: { slug: "dua" } }] });
  const [added] = await w.db
    .insert(kelompok)
    .values({ desaId: w.desaId, slug: "baru-saja", name: "Baru Saja", timezone: SYDNEY, createdAt: now })
    .returning();
  expect((await listAttention(w.db, w.admin, now))[0]).toMatchObject({ reports: { length: 2 } });
  await w.db.delete(kelompok).where(eq(kelompok.id, added?.id ?? 0));
  const nextDay = await listAttention(w.db, w.admin, new Date(now.getTime() + 25 * 3_600_000));
  expect(nextDay.map((a) => a.kind)).toEqual(["late", "waiting", "no_phone"]);
});
