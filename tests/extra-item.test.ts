import { beforeAll, describe, expect, it } from "vitest";
import { changeReport, editReport, getReport, saveReport } from "@/lib/data/reports";
import { itemsToRead, progress } from "@/lib/report/progress";
import { nextItem, stepOf } from "@/lib/report/steps";
import { ITEMS } from "@/lib/report/types";
import { currentMonth } from "@/lib/time";
import { setSetting } from "@/lib/settings";
import { COMPLETE, figures, testWorld } from "./helpers";

const points = (...text: string[]) => ({ none: false, points: text });

describe("Laporan lainnya", () => {
  it("never counts, as done or as missing", () => {
    expect(progress(figures(COMPLETE))).toMatchObject({ done: 6, total: 6, complete: true, missing: [] });
    expect(progress(figures({ lainnya: points("Bab tiga.") }))).toMatchObject({ done: 0, total: 6 });
    expect(progress(figures()).missing).not.toContain("lainnya");
  });

  it("is only there to read when something is written", () => {
    expect(itemsToRead(figures(COMPLETE))).toEqual([...ITEMS]);
    expect(itemsToRead(figures({ lainnya: points("Bab tiga.") }))).toEqual([...ITEMS, "lainnya"]);
  });

  it("is a step of its own that the form never leads to", () => {
    expect(stepOf("lainnya")).toEqual({ item: "lainnya", part: 1 });
    for (const item of ITEMS) expect(nextItem(figures(COMPLETE), item)).toBeNull();
    expect(nextItem(figures(COMPLETE), "lainnya")).toBeNull();
    expect(nextItem(figures({ ...COMPLETE, infaqPct: null }), "lainnya")).toBe("infaq");
  });
});

describe("saving it", () => {
  let w: Awaited<ReturnType<typeof testWorld>>;
  const now = new Date("2027-03-20T00:00:00Z");
  let ref: { kelompokId: number; month: { year: number; month: number } };
  beforeAll(async () => {
    w = await testWorld();
    await setSetting(w.db, w.admin, "firstMonth", "2027-01");
    ref = { kelompokId: w.satu.id, month: currentMonth(now) };
  });

  it("keeps the order, at most five points, and has no Tidak ada", async () => {
    const five = ["Satu", "Dua", "Tiga", "Empat", "Lima"];
    expect((await saveReport(w.db, w.penerobos, ref, { lainnya: points(...five) }, now)).figures?.lainnya).toEqual(points(...five));
    await expect(saveReport(w.db, w.penerobos, ref, { lainnya: points(...five, "Enam") }, now)).rejects.toThrow();
    await expect(saveReport(w.db, w.penerobos, ref, { lainnya: { none: true, points: [] } }, now)).rejects.toThrow();
    expect((await saveReport(w.db, w.penerobos, ref, { lainnya: points() }, now)).figures?.lainnya).toEqual(points());
  });

  it("does not overwrite what someone else typed", async () => {
    await saveReport(w.db, w.ku, ref, { lainnya: points("Dari KU") }, now);
    const { report, conflicts } = await editReport(w.db, w.penerobos, ref, { lainnya: points("Dari penerobos") }, { lainnya: [points()] }, now);
    expect(conflicts).toEqual(["lainnya"]);
    expect(report.figures?.lainnya).toEqual(points("Dari KU"));
  });

  it("is sent and approved with the rest, and desa sees it only then", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    expect((await getReport(w.db, w.ki, ref, now)).figures?.lainnya).toEqual(points("Dari KU"));
    expect((await getReport(w.db, w.desa, ref, now)).figures).toBeNull();
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision }, { now });
    expect((await getReport(w.db, w.desa, ref, now)).figures?.lainnya).toEqual(points("Dari KU"));
  });
});
