import { createElement as h, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { ReportSheet } from "@/app/reports/[kelompok]/[month]/sheet/report-sheet";
import { ReportList } from "@/components/report/report-list";
import { SheetParts } from "@/components/report/sheet-parts";
import { saveReport, type ReportPatch } from "@/lib/data/reports";
import { getSheet, type SheetView } from "@/lib/data/sheet";
import { EXTRA_ITEM, ITEMS, type ReportFigures } from "@/lib/report/types";
import { COMPLETE, figures, testWorld } from "./helpers";

const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((m) => m[1]).sort();
const FULL = { ...COMPLETE, lainnya: { none: false, points: ["Bab tiga."] } } satisfies ReportPatch;

const list = (of: ReportFigures, more: Partial<ComponentProps<typeof ReportList>> = {}) =>
  renderToStaticMarkup(
    h(SheetParts, { children: h(ReportList, { name: { kelompok: "satu", month: "2027-02" }, figures: of, previous: null, warned: [], fill: false, sheetBeside: true, ...more }) }),
  );
const points = (html: string) => all(html, /<button[^>]* data-shows="(\w+)"/g);

describe("the list beside the sheet", () => {
  let sheet: SheetView;
  beforeAll(async () => {
    const w = await testWorld();
    const now = new Date("2027-03-03T00:00:00Z");
    const ref = { kelompokId: w.satu.id, month: { year: 2027, month: 2 } };
    await saveReport(w.db, w.penerobos, ref, FULL, now);
    sheet = await getSheet(w.db, w.ku, ref, now);
  });
  const sections = (of: ReportFigures) => all(renderToStaticMarkup(h(ReportSheet, { sheet, figures: of, draft: true })), /<section[^>]* data-part="(\w+)"/g);

  it("has a button for every item, and every button has one section on the sheet", () => {
    for (const [of, items] of [
      [figures(FULL), [...ITEMS, EXTRA_ITEM]],
      [figures(COMPLETE), [...ITEMS]],
      // A month that closed before it was filled in.
      [figures(), [...ITEMS]],
    ] as const) {
      expect(points(list(of))).toEqual([...items, "sheet"].sort());
      expect(sections(of)).toEqual([...items].sort());
    }
  });

  it("keeps the way to the sheet's own page, where the PDF is", () => {
    expect(list(figures(FULL), { draft: false })).toMatch(/href="\/reports\/satu\/2027-02\/sheet">Buka PDF/);
    expect(list(figures(FULL))).toMatch(/href="\/reports\/satu\/2027-02\/sheet">Buka draf/);
  });

  it("leads to the form while the report can be filled in", () => {
    const filling = list(figures(FULL), { fill: true });
    expect(points(filling)).toEqual(["sheet"]);
    expect(filling.match(/href="\/reports\/satu\/2027-02\/edit/g)).toHaveLength(ITEMS.length + 1);
    // No sheet beside it: in the form, or while something is still empty.
    expect(points(list(figures(FULL), { fill: true, sheetBeside: false }))).toEqual([]);
  });
});
