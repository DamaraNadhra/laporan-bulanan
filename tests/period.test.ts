import { beforeEach, describe, expect, it } from "vitest";
import { changeReport, saveReport, type ReportPatch } from "@/lib/data/reports";
import { getDesaPeriod, getKelompokPeriod } from "@/lib/data/period-report";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { mergePoints } from "@/lib/report/merged-points";
import { coverageText, desaCoverageText, desaSensusNotes, summed, sumNote } from "@/lib/report/period";
import { kindOf, monthIn, monthList, parseRange, quarters, rangeKey, rangeLabel, semesters, shortRangeLabel, sinceJanuary, type MonthRange } from "@/lib/report/range";
import { unrecordedText } from "@/lib/report/sheet-text";
import { setSetting } from "@/lib/settings";
import type { Month } from "@/lib/time";
import { COMPLETE, SIGNATURE, testWorld } from "./helpers";

const m = (year: number, month: number): Month => ({ year, month });
const range = (key: string): MonthRange => {
  const r = parseRange(key);
  if (!r) throw new Error(key);
  return r;
};

describe("ranges", () => {
  it("read an address, and refuse one that is not a range", () => {
    expect(rangeKey(range("2027-01_2027-03"))).toBe("2027-01_2027-03");
    expect(parseRange("2027-01_2028-12")).not.toBeNull();
    for (const bad of ["2027-01", "2027-03_2027-01", "2027-01_2029-01", "2027-01_2027-13", "2027-01_2027-03_2027-04", "periode", ""]) {
      expect(parseRange(bad)).toBeNull();
    }
  });

  it("are named by their months", () => {
    expect(rangeLabel(range("2027-01_2027-03"))).toBe("Januari–Maret 2027");
    expect(rangeLabel(range("2026-11_2027-02"))).toBe("November 2026–Februari 2027");
    expect(shortRangeLabel(range("2026-11_2027-02"))).toBe("Nov 2026–Feb 2027");
    expect(monthIn(range("2027-01_2027-03"), m(2027, 2))).toBe("Februari");
    expect(monthIn(range("2026-11_2027-02"), m(2027, 2))).toBe("Februari 2027");
  });

  it("list months, with a long row taken together", () => {
    const year = range("2027-01_2027-12");
    expect(monthList(year, [m(2027, 2)])).toBe("Februari");
    expect(monthList(year, [m(2027, 1), m(2027, 2)])).toBe("Januari dan Februari");
    expect(monthList(year, [1, 3, 4, 5, 7].map((n) => m(2027, n)))).toBe("Januari, Maret–Mei, dan Juli");
  });

  it("make quarters, semesters and year to date", () => {
    expect(quarters(2027).map((r) => rangeLabel(r))).toEqual(["Januari–Maret 2027", "April–Juni 2027", "Juli–September 2027", "Oktober–Desember 2027"]);
    expect(semesters(2027).map((r) => rangeLabel(r))).toEqual(["Januari–Juni 2027", "Juli–Desember 2027"]);
    const ytd = (year: number, today: Month, approved: Month[] = []) => rangeKey(sinceJanuary(year, today, approved));
    expect(ytd(2027, m(2027, 4))).toBe("2027-01_2027-03");
    expect(ytd(2027, m(2027, 4), [m(2027, 4)])).toBe("2027-01_2027-04");
    expect(ytd(2027, m(2027, 1))).toBe("2027-01_2027-01");
    expect(ytd(2026, m(2027, 1))).toBe("2026-01_2026-12");
  });

  it("know which choice they came from", () => {
    expect(["2027-04_2027-06", "2027-07_2027-12", "2027-01_2027-05", "2026-12_2027-02", "2027-02_2027-02"].map((k) => kindOf(range(k)))).toEqual([
      "kuartal",
      "semester",
      "sejak-januari",
      "rentang",
      "bulan",
    ]);
  });
});

const now = new Date("2027-04-02T00:00:00Z");
const quarter = range("2027-01_2027-03");
let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
  await setSetting(w.db, w.admin, "firstMonth", "2026-12");
});

/** Sent, and approved unless `ki` is null, while the month could still be filled in. */
async function send(month: Month, patch: ReportPatch = {}, ki: Viewer | null = w.ki, penerobos: Viewer = w.penerobos) {
  const at = new Date(Date.UTC(month.year, month.month - 1, 20));
  const ref = { kelompokId: penerobos.kelompokId ?? 0, month };
  await saveReport(w.db, penerobos, ref, { ...COMPLETE, ...patch }, at);
  const { revision } = await changeReport(w.db, penerobos, ref, { type: "submit" }, { now: at });
  if (ki) await changeReport(w.db, ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
}

describe("one kelompok over several months", () => {
  const load = (viewer: Viewer = w.penerobos, r = quarter, at = now) => getKelompokPeriod(w.db, viewer, { kelompokId: w.satu.id, range: r }, at);

  it("adds up headcounts and works out percentages from the sums", async () => {
    await send(m(2027, 1), { totalJamaah: 100, hadirPct: 80, wajibInfaq: 80, infaqPct: 100 });
    await send(m(2027, 2), { totalJamaah: 100, hadirPct: 80, wajibInfaq: 80, infaqPct: 100 });
    await send(m(2027, 3), { totalJamaah: 200, hadirPct: 40, terlambatPct: 45, wajibInfaq: 40, infaqPct: 50 });
    const { totals } = await load();
    // 80 + 80 + 80 of 400. The average of the percentages would be 66,7%.
    expect(totals.absensi).toMatchObject({ total: 400, hadir: 240, hadirPct: 60, terlambat: 100, terlambatPct: 25, counted: 3 });
    expect(totals.infaq).toMatchObject({ wajib: 200, infaq: 180, infaqPct: 90, tidakInfaq: 20, tidakInfaqPct: 10 });
  });

  it("does not add up sensus: the last month, compared with the month before the period", async () => {
    await send(m(2026, 12), { balita: 8 });
    await send(m(2027, 1), { balita: 10 });
    await send(m(2027, 2), { balita: 12 });
    await send(m(2027, 3), { balita: 18 });
    const { totals, before } = await load();
    expect(totals.sensus).toMatchObject({ total: 200, balita: 18, counted: 1 });
    expect(before).toMatchObject({ month: m(2026, 12), figures: { balita: 8 } });
  });

  it("counts approved months only, and says which are missing and why", async () => {
    await send(m(2026, 12), {}, null);
    await send(m(2027, 1), { balita: 10 });
    await send(m(2027, 2), { totalJamaah: 900 }, null);
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa, w.admin]) {
      const period = await load(viewer);
      expect(period.months.map((x) => x.month)).toEqual([m(2027, 1)]);
      expect(period.totals.absensi?.total).toBe(200);
      expect(period.totals.sensus?.balita).toBe(10);
      expect(period.before).toBeNull();
      expect(coverageText(quarter, period)).toBe("1 dari 3 bulan terhitung. Belum disetujui KI: Februari dan Maret.");
    }
    const year = range("2026-10_2027-06");
    expect(coverageText(year, await load(w.desa, year))).toBe(
      "1 dari 9 bulan terhitung. Belum disetujui KI: Desember 2026 dan Februari 2027–April 2027. Belum dimulai: Mei 2027 dan Juni 2027. Belum memakai aplikasi ini: Oktober 2026 dan November 2026.",
    );
  });

  it("drops a month the moment admin reopens it", async () => {
    await send(m(2027, 1));
    await send(m(2027, 2));
    expect((await load()).months).toHaveLength(2);
    await changeReport(w.db, w.admin, { kelompokId: w.satu.id, month: m(2027, 2) }, { type: "reopen" }, { now });
    expect((await load()).months.map((x) => x.month.month)).toEqual([1]);
  });

  it("has nothing to add up when no month is approved", async () => {
    expect((await load()).totals).toEqual({ absensi: null, infaq: null, sensus: null });
  });

  it("merges the points with their month, and leaves out Belum ada", async () => {
    await send(m(2027, 1), { kendala: { none: false, points: ["Keran air mampet", "Lampu mati"] } });
    await send(m(2027, 2));
    await send(m(2027, 3), { kendala: { none: false, points: ["Atap bocor"] } });
    const sources = (await load()).months.map((x) => ({ label: monthIn(quarter, x.month), figures: x.figures }));
    expect(mergePoints(sources, "kendala")).toEqual([
      { text: "Keran air mampet", label: "Januari" },
      { text: "Lampu mati", label: "Januari" },
      { text: "Atap bocor", label: "Maret" },
    ]);
    expect(mergePoints(sources, "usulan")).toEqual([]);
  });

  it("says how many people were not recorded, over all months", async () => {
    await send(m(2027, 1), { totalJamaah: 100 });
    await send(m(2027, 2), { totalJamaah: 100, hadirPct: 60 });
    const { absensi } = (await load()).totals;
    expect(absensi && unrecordedText(absensi, true)).toBe("Belum tercatat 10%, 20 dari 200.");
  });

  it("says that sums are not a number of people, and only when there is something to add up", async () => {
    await send(m(2027, 1));
    expect(sumNote([await load()], "bulan")).toBeNull();
    expect(summed(1)).toBe("1 bulan");
    await send(m(2027, 2));
    expect(sumNote([await load()], "bulan")).toBe("Absensi dan infaq adalah jumlah 2 bulan. Orang yang sama dihitung lagi setiap bulan, jadi ini bukan jumlah orang.");
    expect(summed(2)).toBe("jumlah 2 bulan");
    expect(sumNote((await getDesaPeriod(w.db, w.desa, quarter, now)).rows, "laporan bulanan")).toContain("jumlah 2 laporan bulanan.");
  });

  it("does not exist for another kelompok", async () => {
    await send(m(2027, 1));
    for (const viewer of [w.penerobosDua, w.kiDua]) await expect(load(viewer)).rejects.toThrow(NotFoundError);
  });
});

describe("the desa over several months", () => {
  const sendDua = (month: Month, patch: ReportPatch = {}) => send(month, patch, w.kiDua, w.penerobosDua);
  const load = (viewer: Viewer = w.desa) => getDesaPeriod(w.db, viewer, quarter, now);

  it("adds up every approved report of every kelompok, and takes sensus once per kelompok", async () => {
    await send(m(2027, 1), { totalJamaah: 100, hadirPct: 50 });
    await send(m(2027, 2), { totalJamaah: 100, hadirPct: 50, balita: 20 });
    await sendDua(m(2027, 2), { totalJamaah: 300, hadirPct: 90, balita: 28 });
    for (const viewer of [w.desa, w.admin]) {
      const { totals } = await load(viewer);
      expect(totals.absensi).toMatchObject({ total: 500, hadir: 370, hadirPct: 74, counted: 3 });
      expect(totals.sensus).toMatchObject({ balita: 48, total: 412, counted: 2 });
    }
  });

  it("keeps a kelompok in the sensus with its own last month, and says so", async () => {
    await send(m(2027, 1), { balita: 10 });
    await sendDua(m(2027, 3), { balita: 18 });
    const { totals, sensus } = await load();
    expect(totals.sensus?.total).toBe(392);
    expect(sensus).toMatchObject({ month: m(2027, 3), older: [{ name: "Satu", month: m(2027, 1) }] });
    expect(sensus && desaSensusNotes(quarter, sensus)[1]).toBe("Maret belum disetujui, jadi memakai bulan terakhirnya: Satu (Januari).");
  });

  it("compares sensus only when the month before covers the same kelompok", async () => {
    await send(m(2026, 12), { balita: 8 });
    await send(m(2027, 1));
    expect((await load()).sensus).toMatchObject({ before: 190, notBefore: [] });
    await sendDua(m(2027, 1));
    const { sensus } = await load();
    expect(sensus).toMatchObject({ before: null, notBefore: ["Dua"] });
    expect(sensus && desaSensusNotes(quarter, sensus)).toEqual([
      "Jamaah pada bulan terakhir, tidak dijumlah.",
      "Tidak dibandingkan dengan Desember 2026: Dua tidak punya laporan yang disetujui.",
    ]);
  });

  it("names the kelompok and months that are missing", async () => {
    await send(m(2027, 1));
    await send(m(2027, 2));
    await send(m(2027, 3));
    await sendDua(m(2027, 2));
    expect(desaCoverageText(quarter, (await load()).rows)).toBe("4 dari 6 laporan terhitung. Belum disetujui KI: Dua (Januari dan Maret).");
    await sendDua(m(2027, 1));
    await sendDua(m(2027, 3));
    expect(desaCoverageText(quarter, (await load()).rows)).toBe("Semua 6 laporan dari 2 kelompok terhitung.");
  });

  it("is closed to every kelompok account", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) await expect(load(viewer)).rejects.toThrow(ForbiddenError);
  });
});
