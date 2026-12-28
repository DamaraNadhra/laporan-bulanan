import { describe, expect, it } from "vitest";
import type { ReportView } from "@/lib/data/reports";
import type { PeriodFigures } from "@/lib/report/period";
import { desaTotals } from "@/lib/report/calc";
import { parseRange, type MonthRange } from "@/lib/report/range";
import { compareKelompok, comparePeriods, recentTrend, trendOf } from "@/lib/report/trend";
import type { ReportFigures } from "@/lib/report/types";
import type { Month } from "@/lib/time";
import { COMPLETE, figures } from "./helpers";

const range = (key: string): MonthRange => {
  const r = parseRange(key);
  if (!r) throw new Error(key);
  return r;
};
const m = (month: number, year = 2027): Month => ({ year, month });
/** What one kelompok reported from January on. Null for a month the KI has not approved. */
const kelompok = (...list: (Partial<ReportFigures> | null)[]): PeriodFigures => ({
  months: list.flatMap((f, i) => (f ? [{ month: m(i + 1), figures: figures({ ...COMPLETE, ...f }) }] : [])),
  before: null,
  missing: { unapproved: list.flatMap((f, i) => (f ? [] : [m(i + 1)])), upcoming: [], unknown: [] },
});
const people = (n: number) => ({ dewasaLaki: n, dewasaWanita: 0, generus: 0, balita: 0 });
const quarter = range("2027-01_2027-03");

describe("a kelompok from month to month", () => {
  it("shows the percentages as they were typed, and how they moved from the first month to the last", () => {
    const trend = trendOf(quarter, [kelompok({ hadirPct: 80.5, infaqPct: 90, ...people(100) }, { hadirPct: 70 }, { hadirPct: 78, infaqPct: 90, ...people(110) })]);
    expect(trend?.months.map((x) => x.values.hadir)).toEqual([80.5, 70, 78]);
    expect(trend?.changes).toEqual({ hadir: "turun 2,5 poin dari Januari", infaq: "sama seperti Januari", jamaah: "naik 10 (10%) dari Januari" });
  });

  it("keeps a place for a month without approval, for sensus too", () => {
    const trend = trendOf(quarter, [kelompok({}, null, {})]);
    expect(trend?.months.map((x) => x.counted)).toEqual([1, 0, 1]);
    expect(trend?.months[1]?.values).toEqual({ hadir: null, infaq: null, jamaah: null });
  });

  it("is not there with one month or none", () => {
    expect(trendOf(quarter, [kelompok({}, null, null)])).toBeNull();
    expect(trendOf(quarter, [kelompok(null, null, null)])).toBeNull();
  });

  it("leaves out months from before the app and months still to begin", () => {
    const k = kelompok({}, {});
    k.missing = { unapproved: [], unknown: [m(11, 2026), m(12, 2026)], upcoming: [m(3)] };
    const trend = trendOf(range("2026-11_2027-03"), [k]);
    expect(trend?.months.map((x) => x.month)).toEqual([m(1), m(2)]);
    expect(trend?.changes.hadir).toBe("sama seperti Januari 2027");
  });

  it("goes six months back from the month on the page, and counts approved months only", () => {
    const report = (month: number, status: "approved" | "submitted") => ({ period: m(month), status, figures: figures(COMPLETE) }) as unknown as ReportView;
    const all = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => report(n, n === 7 ? "submitted" : "approved"));
    const trend = recentTrend(all, m(7), new Date("2027-08-20T00:00:00Z"));
    expect(trend?.months.map((x) => [x.month.month, x.counted])).toEqual([[2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 0]]);
  });
});

describe("a desa from month to month", () => {
  it("weighs the percentages by the people they are about", () => {
    const trend = trendOf(quarter, [kelompok({ totalJamaah: 300, hadirPct: 80 }, {}), kelompok({ totalJamaah: 100, hadirPct: 40 }, {})]);
    expect(trend?.months[0]?.values.hadir).toBe(70);
  });

  it("does not make a report that is still to come look like people who left", () => {
    const trend = trendOf(quarter, [kelompok(people(100), people(101), people(102)), kelompok(people(50), people(50), null)]);
    expect(trend?.months.map((x) => [x.values.jamaah, x.counted])).toEqual([[150, 2], [151, 2], [152, 1]]);
    // March's percentages are about one kelompok and January's about two, so only the people are compared.
    expect(trend?.changes).toEqual({ hadir: null, infaq: null, jamaah: "naik 2 (1,3%) dari Januari" });
  });

  it("does not compare people when a kelompok joined later", () => {
    const trend = trendOf(quarter, [kelompok(people(100), people(100), people(100)), kelompok(null, people(50), people(50))]);
    expect(trend?.months.map((x) => x.values.jamaah)).toEqual([100, 150, 150]);
    expect(trend?.changes.jamaah).toBeNull();
  });
});

describe("the kelompok of a desa beside each other", () => {
  const one = desaTotals([figures({ ...COMPLETE, hadirPct: 80 })]);

  it("names a kelompok without an approved report, with no figures", () => {
    const comparison = compareKelompok([{ name: "Satu", totals: one }, { name: "Dua", totals: null }, { name: "Tiga", totals: one }], one);
    expect(comparison?.rows.map((r) => [r.name, r.values?.hadir ?? null])).toEqual([["Satu", 80], ["Dua", null], ["Tiga", 80]]);
    expect(comparison?.rows[1]?.values).toBeNull();
  });

  it("is not there with fewer than two to compare", () => {
    expect(compareKelompok([{ name: "Satu", totals: one }, { name: "Dua", totals: null }], one)).toBeNull();
  });

  it("over several months uses the same totals as the rest of the report: sensus is the last month, not a sum", () => {
    const comparison = comparePeriods([
      { name: "Satu", ...kelompok({ totalJamaah: 100, hadirPct: 60, ...people(100) }, { totalJamaah: 300, hadirPct: 80, ...people(120) }) },
      { name: "Dua", ...kelompok(people(50), null) },
    ]);
    expect(comparison?.rows.map((r) => [r.values?.hadir, r.values?.jamaah])).toEqual([[75, 120], [80, 50]]);
    expect(comparison?.desa.jamaah).toBe(170);
  });
});
