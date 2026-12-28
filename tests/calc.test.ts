import { describe, expect, it } from "vitest";
import { absensi, absensiSum, change, desaTotals, headcount, infaq, percentOf, sensusTotal } from "@/lib/report/calc";
import { formatPercent, parseCount, parsePercent } from "@/lib/report/format";
import { progress } from "@/lib/report/progress";
import { itemSummary } from "@/lib/report/summary";
import { WARNING_LIMITS, warnings } from "@/lib/report/warnings";
import { COMPLETE, figures } from "./helpers";

const complete = figures(COMPLETE);

describe("headcounts", () => {
  it("rounds to the nearest person", () => {
    expect(headcount(125, 5)).toBe(6);
    expect(headcount(125, 5.6)).toBe(7);
    expect(headcount(10, 25)).toBe(3);
    expect(headcount(200, 0)).toBe(0);
    expect(headcount(0, 50)).toBe(0);
    expect(headcount(37, 100)).toBe(37);
  });

  it("keeps an exact half exact for one-decimal percentages", () => {
    // 1000 * 0.05% steps would drift in floating point; tenths do not.
    expect(headcount(1000, 1.1)).toBe(11);
    expect(headcount(500, 0.1)).toBe(1);
  });

  it("gives absensi headcounts and the people not recorded", () => {
    const a = absensi(figures({ totalJamaah: 100, hadirPct: 50, terlambatPct: 10, izinPct: 20, tanpaKeteranganPct: 5 }));
    expect(a).toEqual({ total: 100, hadir: 50, terlambat: 10, izin: 20, tanpaKeterangan: 5, recordedPct: 85, unrecorded: 15 });
  });

  it("does not report rounding as missing people at 100%", () => {
    const a = absensi(figures({ totalJamaah: 7, hadirPct: 50, terlambatPct: 20, izinPct: 20, tanpaKeteranganPct: 10 }));
    expect(a?.recordedPct).toBe(100);
    expect(a?.unrecorded).toBe(0);
  });

  it("adds up the absensi percentages while they are typed, without drifting", () => {
    expect(absensiSum(figures())).toBe(0);
    expect(absensiSum(figures({ hadirPct: 48.5, izinPct: 21 }))).toBe(69.5);
    expect(absensiSum(figures({ hadirPct: 48.5, terlambatPct: 11, izinPct: 21, tanpaKeteranganPct: 5.6 }))).toBe(86.1);
    expect(absensiSum(figures({ hadirPct: 33.3, terlambatPct: 33.3, izinPct: 33.3, tanpaKeteranganPct: 0.1 }))).toBe(100);
    expect(absensiSum(figures({ hadirPct: 100, izinPct: 12 }))).toBe(112);
  });

  it("is null while a field is empty, and treats 0 as filled in", () => {
    expect(absensi(figures({ totalJamaah: 100, hadirPct: 50 }))).toBeNull();
    expect(absensi(figures({ totalJamaah: 0, hadirPct: 0, terlambatPct: 0, izinPct: 0, tanpaKeteranganPct: 0 }))?.hadir).toBe(0);
  });

  it("makes infaq and tidak infaq add up to everyone", () => {
    expect(infaq(figures({ wajibInfaq: 105, infaqPct: 88 }))).toEqual({
      wajib: 105,
      infaq: 92,
      infaqPct: 88,
      tidakInfaq: 13,
      tidakInfaqPct: 12,
    });
    expect(infaq(figures({ wajibInfaq: 3, infaqPct: 33.3 }))?.tidakInfaqPct).toBe(66.7);
    expect(infaq(figures({ wajibInfaq: 105 }))).toBeNull();
  });

  it("adds up sensus only when complete", () => {
    expect(sensusTotal(complete)).toBe(200);
    expect(sensusTotal(figures({ dewasaLaki: 1, dewasaWanita: 1, generus: 1 }))).toBeNull();
  });
});

describe("desa totals", () => {
  it("weighs a bigger kelompok more", () => {
    const big = figures({ ...COMPLETE, totalJamaah: 300, hadirPct: 90, terlambatPct: 0, izinPct: 10, tanpaKeteranganPct: 0 });
    const small = figures({ ...COMPLETE, totalJamaah: 100, hadirPct: 50, terlambatPct: 0, izinPct: 50, tanpaKeteranganPct: 0 });
    const t = desaTotals([big, small]);
    expect(t.absensi).toMatchObject({ total: 400, hadir: 320, hadirPct: 80, izin: 80, izinPct: 20, counted: 2 });
  });

  it("weighs the typed percentages, not the rounded people", () => {
    const sizes = [64, 24, 36].map((wajibInfaq) => figures({ ...COMPLETE, wajibInfaq, infaqPct: 90 }));
    // 58 + 22 + 32 of 124 people would be 90,3%.
    expect(desaTotals(sizes).infaq).toMatchObject({ wajib: 124, infaq: 112, infaqPct: 90, tidakInfaq: 12, tidakInfaqPct: 10 });
  });

  it("misses nobody when every report makes 100%, also when the parts round to less", () => {
    const thirds = { hadirPct: 33.3, terlambatPct: 33.3, izinPct: 33.4, tanpaKeteranganPct: 0 };
    const t = desaTotals([figures({ ...COMPLETE, ...thirds, totalJamaah: 7 }), figures({ ...COMPLETE, totalJamaah: 9 })]);
    expect(t.absensi).toMatchObject({ recordedPct: 100, unrecorded: 0 });
  });

  it("leaves a kelompok out of an item it has not filled in", () => {
    const t = desaTotals([complete, figures({ wajibInfaq: 50, infaqPct: 50 })]);
    expect(t.absensi).toMatchObject({ total: 200, counted: 1 });
    expect(t.infaq).toMatchObject({ wajib: 200, infaq: 160, tidakInfaq: 40, infaqPct: 80, tidakInfaqPct: 20, counted: 2 });
    expect(t.sensus).toMatchObject({ total: 200, dewasaLaki: 70, counted: 1 });
  });

  it("is null without any figures", () => {
    expect(desaTotals([])).toEqual({ absensi: null, infaq: null, sensus: null });
    expect(percentOf(1, 0)).toBeNull();
  });
});

describe("change against last month", () => {
  it("gives the difference and direction", () => {
    expect(change(150, 200)).toEqual({ from: 200, to: 150, diff: -50, percent: -25, direction: "down" });
    expect(change(5.6, 5.3)?.diff).toBe(0.3);
    expect(change(4, 4)?.direction).toBe("same");
    expect(change(4, 0)?.percent).toBeNull();
  });

  it("is null when there is nothing to compare", () => {
    expect(change(null, 3)).toBeNull();
    expect(change(3, null)).toBeNull();
    expect(change(3, undefined)).toBeNull();
  });
});

describe("warnings", () => {
  const last = { figures: complete, monthName: "Februari" };
  const fields = (part: Partial<typeof complete>) => warnings({ ...complete, ...part }, last).map((w) => w.field);

  it("says nothing about an ordinary month", () => {
    expect(warnings(complete, last)).toEqual([]);
  });

  it("flags headcounts from 25%", () => {
    expect(fields({ totalJamaah: 151 })).toEqual([]);
    expect(fields({ totalJamaah: 150 })).toEqual(["totalJamaah"]);
    expect(fields({ wajibInfaq: 75 })).toEqual(["wajibInfaq"]);
    expect(fields({ dewasaLaki: 120 })).toEqual(["sensusTotal"]);
  });

  it("ignores a big share of very few people", () => {
    const tiny = { figures: figures({ ...COMPLETE, totalJamaah: 8 }), monthName: "Februari" };
    expect(warnings(figures({ ...COMPLETE, totalJamaah: 4 }), tiny)).toEqual([]);
    expect(warnings(figures({ ...COMPLETE, totalJamaah: 13 }), tiny)).toHaveLength(1);
  });

  it("flags percentages from 20 points", () => {
    expect(fields({ hadirPct: 60.1, izinPct: 29.9 })).toEqual([]);
    expect(fields({ hadirPct: 60, izinPct: 30 })).toEqual(["hadirPct", "izinPct"]);
    expect(fields({ infaqPct: 70 })).toEqual(["infaqPct"]);
  });

  it("flags absensi that does not add up to about 100%, without a previous month", () => {
    const gap = warnings({ ...complete, izinPct: 0 }, null);
    expect(gap.map((w) => w.message)).toEqual(["Jumlahnya baru 90%, kurang 10%."]);
    expect(warnings({ ...complete, izinPct: 20 }, null)[0]?.message).toBe("Jumlahnya 110%, lebih 10%.");
    expect(warnings({ ...complete, izinPct: 10 - WARNING_LIMITS.absensiSum }, null)).toEqual([]);
    expect(warnings({ ...complete, totalJamaah: 0, hadirPct: 0, izinPct: 0 }, null)).toEqual([]);
  });

  it("writes the message with last month's name and value", () => {
    expect(warnings({ ...complete, hadirPct: 52.5, izinPct: 29.9, terlambatPct: 12.6 }, last)[0]?.message).toBe(
      "Hadir turun 27,5 poin dari Februari (80%).",
    );
    expect(warnings({ ...complete, dewasaLaki: 120 }, last)[0]?.message).toMatch(/^Total sensus naik \d+ \([\d,]+%\) dari 200 jiwa di Februari\.$/);
  });
});

describe("progress", () => {
  it("counts finished items out of six", () => {
    expect(progress(figures())).toMatchObject({ done: 0, total: 6, complete: false });
    expect(progress(complete)).toMatchObject({ done: 6, complete: true, missing: [] });
    expect(progress(figures({ wajibInfaq: 10, infaqPct: 0, totalJamaah: 5 })).missing).toEqual([
      "absensi",
      "sensus",
      "pembangunan",
      "kendala",
      "usulan",
    ]);
  });

  it('counts "Tidak ada" as finished and a blank list as unfinished', () => {
    expect(progress(figures({ usulan: { none: true, points: [] } })).done).toBe(1);
    expect(progress(figures({ usulan: { none: false, points: [] } })).done).toBe(0);
  });

  it("summarises finished items", () => {
    expect(itemSummary(complete, "absensi")).toBe("80% hadir");
    expect(itemSummary(complete, "sensus")).toBe("200 jiwa");
    expect(itemSummary(complete, "pembangunan")).toBe("1 poin");
    expect(itemSummary(complete, "kendala")).toBe("Tidak ada");
    expect(itemSummary(figures(), "infaq")).toBeNull();
  });
});

describe("typed numbers", () => {
  it("accepts 0 to 100 with at most one decimal, comma or point", () => {
    expect(["0", "100", "5,6", "5.6", " 48 "].map(parsePercent)).toEqual([0, 100, 5.6, 5.6, 48]);
    for (const wrong of ["", "101", "100,1", "5,65", "-1", "1e1", "5%", "abc", ",5"]) expect(parsePercent(wrong)).toBeNull();
  });

  it("accepts only whole numbers of people", () => {
    expect(parseCount("125")).toBe(125);
    for (const wrong of ["", "1.5", "-2", "1e3", "12 orang"]) expect(parseCount(wrong)).toBeNull();
  });

  it("shows whole percentages without a decimal", () => {
    expect(formatPercent(48)).toBe("48%");
    expect(formatPercent(5.6)).toBe("5,6%");
  });
});
