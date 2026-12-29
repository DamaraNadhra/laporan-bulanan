import { beforeEach, describe, expect, it } from "vitest";
import { getDesa, getDesaMonth } from "@/lib/data/desa";
import { changeReport, getReport, listReports, saveReport, type ReportPatch } from "@/lib/data/reports";
import { getSheet } from "@/lib/data/sheet";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { compareFigures } from "@/components/desa/compare";
import { english, indonesian } from "@/lib/language";
import { boardGroups, boardStatus, boardSteps } from "@/lib/report/board";
import { comparisonNotes, counted, earlierLines, hasExtra, ownTotals, pointCount, rowSource, totalSource } from "@/lib/report/desa-cells";
import { desaSummary, sheetSummary, unrecordedText } from "@/lib/report/sheet-text";
import { absensi, desaTotals, kelancaran } from "@/lib/report/calc";
import { earlierLine } from "@/lib/report/compare";
import { mergePoints } from "@/lib/report/merged-points";
import { setSetting } from "@/lib/settings";
import { formatMoment, type Month } from "@/lib/time";
import { COMPLETE, figures, SIGNATURE, testWorld } from "./helpers";

const march: Month = { year: 2027, month: 3 };
const february: Month = { year: 2027, month: 2 };
const now = new Date("2027-04-02T00:00:00Z");

let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
});

async function send(penerobos: Viewer, ki: Viewer | null, month: Month, patch: ReportPatch = {}, at = now) {
  const ref = { kelompokId: penerobos.kelompokId ?? 0, month };
  await saveReport(w.db, penerobos, ref, { ...COMPLETE, ...patch }, at);
  const { revision } = await changeReport(w.db, penerobos, ref, { type: "submit" }, { now: at });
  if (ki) await changeReport(w.db, ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
}

describe("desa figures", () => {
  it("count approved reports only, for admin too", async () => {
    await send(w.penerobos, w.ki, march);
    await send(w.penerobosDua, null, march, { totalJamaah: 50 });
    for (const viewer of [w.desa, w.admin]) {
      const data = await getDesaMonth(w.db, viewer, march, now);
      expect(data.rows.map((r) => r.figures?.totalJamaah ?? null)).toEqual([200, null]);
      expect(data.totals.absensi).toMatchObject({ total: 200, hadir: 160, counted: 1 });
      expect(counted(data)).toBe("1 dari 2 kelompok terhitung. Sisanya belum disetujui KI.");
    }
  });

  it("drop a report the moment admin reopens it", async () => {
    await send(w.penerobos, w.ki, march);
    await changeReport(w.db, w.admin, { kelompokId: w.satu.id, month: march }, { type: "reopen" }, { now });
    const data = await getDesaMonth(w.db, w.desa, march, now);
    expect(data.approved).toBe(0);
    expect(data.totals).toEqual({ absensi: null, infaq: null, sensus: null });
  });

  it("are closed to every kelompok account", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      await expect(getDesaMonth(w.db, viewer, march, now)).rejects.toThrow(ForbiddenError);
    }
  });

  it("compare the total only when it covers the same kelompok", async () => {
    await send(w.penerobos, w.ki, february, { hadirPct: 70, balita: 28 });
    await send(w.penerobos, w.ki, march);
    let data = await getDesaMonth(w.db, w.desa, march, now);
    expect(data.lastMonth).toMatchObject({ label: "Februari", missing: [], totals: { absensi: { hadirPct: 70 } } });
    expect(desaSummary(data, "absensi")).toBe("Hadir 80%, 160 dari 200 jamaah. Februari 70%.");
    expect(desaSummary(data, "sensus")).toBe("Total 200 jiwa, turun 10 (4,8%) dari Februari.");
    expect(earlierLines(totalSource(data), "sensus", (t) => t.sensus?.total)).toEqual(["Februari: 210, turun 10 (4,8%)"]);
    expect(comparisonNotes(data)).toEqual([]);

    await send(w.penerobosDua, w.kiDua, march);
    data = await getDesaMonth(w.db, w.desa, march, now);
    expect(data.lastMonth).toMatchObject({ missing: ["Dua"], totals: null });
    expect(desaSummary(data, "absensi")).toBe("Hadir 80%, 320 dari 400 jamaah.");
    expect(comparisonNotes(data)[0]).toContain("Dua tidak punya laporan Februari");
    // Each kelompok keeps its own comparison.
    const [satu] = data.rows;
    expect(satu?.figures && rowSource(data, satu, satu.figures).earlier.map((e) => e.label)).toEqual(["Februari"]);
  });

  it("show last year only when it has data", async () => {
    await setSetting(w.db, w.admin, "firstMonth", "2026-03");
    await send(w.penerobos, w.ki, march);
    expect((await getDesaMonth(w.db, w.desa, march, now)).lastYear).toBeNull();
    await send(w.penerobos, w.ki, { year: 2026, month: 3 }, { hadirPct: 60 }, new Date("2026-04-01T00:00:00Z"));
    expect((await getDesaMonth(w.db, w.desa, march, now)).lastYear).toMatchObject({
      label: "Maret 2026",
      totals: { absensi: { hadirPct: 60 } },
    });
  });

  it("keep typed percentages for a kelompok, and add up points for desa", async () => {
    const typed = figures({ ...COMPLETE, totalJamaah: 33, hadirPct: 48 });
    expect(ownTotals(typed).absensi).toMatchObject({ hadir: 16, hadirPct: 48 });
    await send(w.penerobos, w.ki, march);
    await send(w.penerobosDua, w.kiDua, march, { pembangunan: { none: false, points: ["a", "b"] } });
    const total = totalSource(await getDesaMonth(w.db, w.desa, march, now));
    expect(pointCount(total, "pembangunan")).toBe(3);
    expect(pointCount(total, "kendala")).toBe("none");
  });
});

describe("the desa board on a phone", () => {
  it("names who is in, who waits for the KI, and who has not sent anything", async () => {
    const names = async () => boardGroups((await getDesaMonth(w.db, w.desa, march, now)).rows.map((r) => r.report)).map((g) => [g.key, g.reports.map((r) => r.kelompok.name)]);
    expect(await names()).toEqual([["unsent", ["Satu", "Dua"]]]);
    await send(w.penerobos, w.ki, march);
    await send(w.penerobosDua, null, march);
    expect(await names()).toEqual([
      ["approved", ["Satu"]],
      ["submitted", ["Dua"]],
    ]);
    // Opened again by admin, it still has to be sent.
    await changeReport(w.db, w.admin, { kelompokId: w.satu.id, month: march }, { type: "reopen" }, { now });
    expect(await names()).toEqual([
      ["submitted", ["Dua"]],
      ["unsent", ["Satu"]],
    ]);
  });

  it("compares one figure from the highest to the lowest, from approved reports only", async () => {
    await send(w.penerobos, w.ki, february, { hadirPct: 70 });
    await send(w.penerobos, w.ki, march, { hadirPct: 50, terlambatPct: 30 });
    await send(w.penerobosDua, null, march);
    const figure = async (label: string, t = indonesian) => compareFigures(await getDesaMonth(w.db, w.desa, march, now), t).find((f) => f.label === label);
    expect((await figure("Hadir"))?.rows.map((r) => r.name)).toEqual(["Satu"]);

    const [, dua] = (await getDesaMonth(w.db, w.desa, march, now)).rows;
    await changeReport(w.db, w.kiDua, { kelompokId: w.dua.id, month: march }, { type: "approve", revision: dua?.report.revision ?? 0, signature: SIGNATURE }, { now });
    expect(await figure("Hadir")).toEqual({
      label: "Hadir",
      desa: { value: "65%", notes: ["260 orang"] },
      mark: 65,
      rows: [
        { name: "Dua", value: "80%", notes: ["160 orang"], bar: 80 },
        { name: "Satu", value: "50%", notes: ["100 orang", "Februari 70%"], bar: 50 },
      ],
    });
    // A number of people adds up, so the desa has no place among the bars.
    expect(await figure("Number of members", english)).toMatchObject({ desa: { value: "400" }, mark: null, rows: [{ bar: 100 }, { bar: 100 }] });
  });
});

describe("the desa report on one page", () => {
  it("knows its desa and kelompok, for desa and admin only", async () => {
    for (const viewer of [w.desa, w.admin]) {
      const desa = await getDesa(w.db, viewer);
      expect(desa).toMatchObject({ name: "Desa Timur", kelompok: [{ name: "Satu" }, { name: "Dua" }] });
      expect((await getDesaMonth(w.db, viewer, march, now)).name).toBe(desa.name);
    }
    await expect(getDesa(w.db, w.ki)).rejects.toThrow(ForbiddenError);
  });

  it("counts hadir and terlambat as kelancaran, over approved kelompok only", async () => {
    await send(w.penerobos, w.ki, march);
    await send(w.penerobosDua, null, march, { totalJamaah: 50, hadirPct: 40, terlambatPct: 20, wajibInfaq: 30, infaqPct: 50 });
    let { totals } = await getDesaMonth(w.db, w.desa, march, now);
    expect(kelancaran(totals)).toEqual({ absensi: { people: 170, total: 200, percent: 85 }, infaq: { people: 135, total: 150, percent: 90 } });

    const [, dua] = await listReports(w.db, w.desa, march, now);
    await changeReport(w.db, w.kiDua, { kelompokId: w.dua.id, month: march }, { type: "approve", revision: dua?.revision ?? 0, signature: SIGNATURE }, { now });
    totals = (await getDesaMonth(w.db, w.desa, march, now)).totals;
    // The people of both, not the average of 85% and 60%.
    expect(kelancaran(totals)).toEqual({ absensi: { people: 200, total: 250, percent: 80 }, infaq: { people: 150, total: 180, percent: 83.3 } });
    expect(totals.absensi).toMatchObject({ hadir: 180, terlambat: 20 });
  });

  it("shows what one kelompok typed, never a percentage of the rounded people", () => {
    const of = (part: object) => kelancaran(desaTotals([figures({ ...COMPLETE, ...part })]));
    // 52 of 60 is 86,7% and 58 of 64 is 90,6%, but nobody typed those.
    expect(of({ totalJamaah: 60, hadirPct: 80, terlambatPct: 6, wajibInfaq: 64, infaqPct: 90 })).toEqual({
      absensi: { people: 52, total: 60, percent: 86 },
      infaq: { people: 58, total: 64, percent: 90 },
    });
    expect(of({ hadirPct: 70.4, terlambatPct: 5.3, infaqPct: 88.5 })).toMatchObject({ absensi: { percent: 75.7 }, infaq: { percent: 88.5 } });
    for (const total of [1, 7, 33, 64, 125, 999]) {
      for (let tenths = 0; tenths <= 1000; tenths += 7) {
        const pct = tenths / 10;
        const t = desaTotals([figures({ ...COMPLETE, totalJamaah: total, hadirPct: pct, wajibInfaq: total, infaqPct: pct })]);
        expect([t.absensi?.hadirPct, t.infaq?.infaqPct]).toEqual([pct, pct]);
      }
    }
  });

  it("works out one kelompok the same way", () => {
    const of = (part: object) => kelancaran(desaTotals([figures({ ...COMPLETE, ...part })]));
    expect(of({ totalJamaah: 125, hadirPct: 48, terlambatPct: 11, wajibInfaq: 105, infaqPct: 88 })).toEqual({
      absensi: { people: 74, total: 125, percent: 59 },
      infaq: { people: 92, total: 105, percent: 88 },
    });
    expect(of({ totalJamaah: 0, wajibInfaq: 0 })).toMatchObject({ absensi: { percent: null }, infaq: { percent: null } });
    expect(of({ hadirPct: null, infaqPct: null })).toEqual({ absensi: null, infaq: null });
  });

  it("puts all points in one list with where they are from", () => {
    const item = (...points: string[]) => ({ none: points.length === 0, points });
    const sources = [
      { label: "Auckland", figures: figures({ pembangunan: item("Lampu parkir", "Gate") }) },
      { label: "Cairns - Desa Timur", figures: figures({ pembangunan: item("Atap") }) },
    ];
    expect(mergePoints(sources, "pembangunan")).toEqual([
      { text: "Lampu parkir", label: "Auckland" },
      { text: "Gate", label: "Auckland" },
      { text: "Atap", label: "Cairns - Desa Timur" },
    ]);
    expect(mergePoints(sources, "kendala")).toEqual([]);
  });

  it("has Laporan lainnya only once an approved report has something there", async () => {
    await send(w.penerobos, w.ki, march);
    await send(w.penerobosDua, null, march, { lainnya: { none: false, points: ["Khotbah bab tiga"] } });
    expect(hasExtra(await getDesaMonth(w.db, w.desa, march, now))).toBe(false);
    const { revision } = await getReport(w.db, w.kiDua, { kelompokId: w.dua.id, month: march }, now);
    await changeReport(w.db, w.kiDua, { kelompokId: w.dua.id, month: march }, { type: "approve", revision, signature: SIGNATURE }, { now });
    const data = await getDesaMonth(w.db, w.desa, march, now);
    expect(hasExtra(data)).toBe(true);
    expect(pointCount(totalSource(data), "lainnya")).toBe(1);
  });
});

describe("the one-page report", () => {
  const satuMarch = () => ({ kelompokId: w.satu.id, month: march });

  it("compares with approved months only, the same for the kelompok and desa", async () => {
    await send(w.penerobos, null, february);
    await send(w.penerobos, w.ki, march);
    for (const viewer of [w.penerobos, w.ki, w.desa, w.admin]) {
      expect((await getSheet(w.db, viewer, satuMarch(), now)).lastMonth).toBeNull();
    }
    await changeReport(w.db, w.penerobos, { kelompokId: w.satu.id, month: february }, { type: "pull_back" }, { now });
    await send(w.penerobos, w.ki, february);
    for (const viewer of [w.penerobos, w.desa]) {
      expect((await getSheet(w.db, viewer, satuMarch(), now)).lastMonth?.label).toBe("Februari");
    }
  });

  it("does not exist for another kelompok, and has no figures for desa before approval", async () => {
    await send(w.penerobos, null, march);
    await expect(getSheet(w.db, w.penerobosDua, satuMarch(), now)).rejects.toThrow(NotFoundError);
    await expect(getSheet(w.db, w.kiDua, satuMarch(), now)).rejects.toThrow(NotFoundError);
    expect((await getSheet(w.db, w.desa, satuMarch(), now)).report.figures).toBeNull();
    expect((await getSheet(w.db, w.ku, satuMarch(), now)).report.figures).not.toBeNull();
  });
});

describe("the status board", () => {
  const rows = async (at = now) => listReports(w.db, w.desa, march, at);

  it("shows the KI and desa steps", async () => {
    await saveReport(w.db, w.penerobos, { kelompokId: w.satu.id, month: march }, { ...COMPLETE, totalJamaah: null }, now);
    let [r] = await rows();
    expect(r && boardSteps(r)).toEqual(["missing", "done", "done", "done", "done", "done", "ahead", "ahead"]);
    expect(r && boardStatus(r, now)).toEqual({ text: "Belum: absensi", missing: true });

    await send(w.penerobos, null, march);
    [r] = await rows();
    expect(r && boardSteps(r).slice(6)).toEqual(["waiting", "ahead"]);
    expect(r && boardStatus(r, now)).toEqual({ text: "Menunggu persetujuan KI", missing: false });

    await changeReport(w.db, w.ki, { kelompokId: w.satu.id, month: march }, { type: "approve", revision: r?.revision ?? 0, signature: SIGNATURE }, { now });
    [r] = await rows();
    expect(r && boardSteps(r).slice(6)).toEqual(["done", "done"]);
    expect(r && boardStatus(r, now)).toEqual({ text: "Masuk hari ini, 11.00", missing: false });
  });

  it("says when a report is complete but not sent, and when nothing is filled in", async () => {
    await saveReport(w.db, w.penerobos, { kelompokId: w.satu.id, month: march }, COMPLETE, now);
    const [satu, dua] = await rows();
    expect(satu && boardStatus(satu, now)).toEqual({ text: "Lengkap, belum dikirim ke KI", missing: false });
    expect(dua && boardStatus(dua, now)).toEqual({ text: "Belum diisi", missing: true });
  });

  it("marks late reports, and closed ones after that", async () => {
    const late = (await rows(new Date("2027-04-08T00:00:00Z")))[0];
    expect(late).toMatchObject({ late: true, state: "draft" });
    const at = new Date("2027-05-08T00:00:00Z");
    const closed = (await rows(at))[0];
    expect(closed && boardStatus(closed, at)).toEqual({ text: "Ditutup, tidak dikirim. Belum diisi", missing: true });
  });
});

describe("sentences", () => {
  const a = figures({ ...COMPLETE, hadirPct: 48, infaqPct: 88 });
  const before = { label: "Februari", figures: figures({ ...COMPLETE, hadirPct: 76, infaqPct: 88, balita: 17 }) };

  it("sum up the one-page report", () => {
    expect(sheetSummary(a, before)).toBe("Hadir 48%, turun dari 76% bulan lalu. Infaq 88%, sama seperti bulan lalu. Sensus 200 jiwa, naik 1 (0,5%) dari Februari.");
    expect(sheetSummary(a, null)).toBe("Hadir 48%. Infaq 88%. Sensus 200 jiwa.");
    expect(sheetSummary(figures(), before)).toBe("Angka laporan ini belum diisi.");
  });

  it("name people the four percentages leave out", () => {
    const text = (part: object) => {
      const x = absensi(figures({ ...COMPLETE, ...part }));
      return x && unrecordedText(x);
    };
    expect(text({ totalJamaah: 125, hadirPct: 48, terlambatPct: 11, izinPct: 21, tanpaKeteranganPct: 5.6 })).toBe("Belum tercatat 14,4%, 18 orang.");
    expect(text({ hadirPct: 85 })).toBe("Tercatat lebih 5%, 10 orang.");
    expect(text({})).toBeNull();
    expect(text({ totalJamaah: 0, hadirPct: 0, terlambatPct: 0, izinPct: 0, tanpaKeteranganPct: 0 })).toBeNull();
  });

  it("describe a change in people", () => {
    expect(earlierLine("sensus", 136, 135, "Februari")).toBe("Februari: 135, naik 1 (0,7%)");
    expect(earlierLine("sensus", 136, 136, "Februari")).toBe("Februari: 136, sama");
    expect(earlierLine("sensus", null, 136, "Februari")).toBe("Februari: 136");
  });

  it("give moments in the kelompok's own time", () => {
    expect(formatMoment(new Date("2027-03-30T09:30:00Z"), "Australia/Brisbane", now)).toBe("30 Maret, 19.30");
    expect(formatMoment(new Date("2027-04-01T14:00:00Z"), "Pacific/Auckland", now)).toBe("hari ini, 03.00");
  });
});
