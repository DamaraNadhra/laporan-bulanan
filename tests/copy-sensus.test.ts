import { expect, it } from "vitest";
import { earlierReports } from "@/lib/report/compare";
import { sensusOf } from "@/lib/report/copy-sensus";
import type { ReportView } from "@/lib/data/reports";
import { COMPLETE, figures } from "./helpers";

const report = (year: number, month: number, status: string) =>
  ({ status, period: { year, month, key: `${year}-${String(month).padStart(2, "0")}` }, figures: figures({ ...COMPLETE, sensusRemarks: "Dua orang pindah." }) }) as unknown as ReportView;

it("takes the four figures of last month and nothing else", () => {
  expect(sensusOf(figures({ ...COMPLETE, sensusRemarks: "Dua orang pindah." }))).toEqual({ dewasaLaki: 70, dewasaWanita: 72, generus: 40, balita: 18 });
});

it("gives back empty fields too, so a copy can be undone", () => {
  expect(sensusOf(figures({ balita: 3 }))).toEqual({ dewasaLaki: null, dewasaWanita: null, generus: null, balita: 3 });
});

it("has nothing to copy in the first month, or while last month is not approved", () => {
  const february = report(2027, 2, "draft");
  expect(earlierReports(report(2027, 1, "draft"), [report(2027, 1, "draft")]).previous).toBeNull();
  expect(earlierReports(february, [report(2027, 1, "submitted"), february]).previous).toBeNull();
  expect(earlierReports(february, [report(2027, 1, "approved"), february]).previous?.name).toBe("Januari");
});
