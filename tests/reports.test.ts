import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { currentPeriod, getPeriod, listOpenPeriods } from "@/lib/data/periods";
import { changeReport, getEarlierReport, getReport, listReportEvents, saveReport } from "@/lib/data/reports";
import { messageOutbox, periods } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError, RuleError } from "@/lib/errors";
import { seedIfEmpty } from "@/lib/seed";
import { getSettings, setSetting } from "@/lib/settings";
import { COMPLETE, reportRow, testDb, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
let w: Awaited<ReturnType<typeof testWorld>>;
let ref: { kelompokId: number; month: typeof month };

beforeEach(async () => {
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
});

describe("saving", () => {
  it("shows an empty report before anything is typed, without storing one", async () => {
    expect(await getReport(w.db, w.penerobos, ref, now)).toMatchObject({ id: null, state: "draft", progress: { done: 0 } });
    expect(await reportRow(w.db, w.satu.id)).toBeUndefined();
  });

  it("saves one item without touching the others, and counts versions", async () => {
    await saveReport(w.db, w.penerobos, ref, { wajibInfaq: 50, infaqPct: 5.6 }, now);
    const r = await saveReport(w.db, w.penerobos, ref, { kendala: { none: false, points: [" satu ", "", "dua"] } }, now);
    expect(r.figures).toMatchObject({ wajibInfaq: 50, infaqPct: 5.6, kendala: { none: false, points: ["satu", "dua"] } });
    expect(r.revision).toBe(3);
    const cleared = await saveReport(w.db, w.penerobos, ref, { kendala: { none: true, points: [] }, infaqPct: null }, now);
    expect(cleared.figures).toMatchObject({ infaqPct: null, kendala: { none: true, points: [] } });
  });

  it("refuses values that do not fit", async () => {
    const wrong = [
      { hadirPct: 101 },
      { hadirPct: -1 },
      { hadirPct: 5.65 },
      { totalJamaah: 1.5 },
      { totalJamaah: -1 },
      { kendala: { none: false, points: ["1", "2", "3", "4", "5", "6"] } },
      { kendala: { none: false, points: ["x".repeat(201)] } },
      { kendala: { none: true, points: ["ada"] } },
      { status: "approved" },
      { kelompokId: 2 },
    ];
    for (const patch of wrong) await expect(saveReport(w.db, w.penerobos, ref, patch as object, now)).rejects.toThrow();
    expect(await reportRow(w.db, w.satu.id)).toBeUndefined();
  });

  it("is blocked while the KI has it, and possible again after Perbaiki", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await expect(saveReport(w.db, w.penerobos, ref, { totalJamaah: 1 }, now)).rejects.toThrow(RuleError);
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now });
    await expect(saveReport(w.db, w.penerobos, ref, { totalJamaah: 201 }, now)).resolves.toMatchObject({ state: "draft" });
  });
});

describe("changing state", () => {
  it("stops the KI approving a version they have not seen", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const seen = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now });
    await saveReport(w.db, w.penerobos, ref, { totalJamaah: 210 }, now);
    await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await expect(changeReport(w.db, w.ki, ref, { type: "approve", revision: seen.revision }, { now })).rejects.toMatchObject({
      code: "changed",
    });
  });

  it("records who did what, and runs extra work in the same transaction", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const notice = { kind: "submitted", toPhone: "61400000000", body: "x", key: "k1" };
    await changeReport(w.db, w.penerobos, ref, { type: "submit" }, {
      now,
      also: async (tx, event) => {
        await tx.insert(messageOutbox).values({ ...notice, reportId: event.reportId });
      },
    });
    expect(await w.db.select().from(messageOutbox)).toHaveLength(1);
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now });
    // A second notice with the same key fails, and takes the state change with it.
    await expect(
      changeReport(w.db, w.penerobos, ref, { type: "submit" }, {
        now,
        also: async (tx) => {
          await tx.insert(messageOutbox).values(notice);
        },
      }),
    ).rejects.toThrow();
    const r = await getReport(w.db, w.penerobos, ref, now);
    expect(r.state).toBe("draft");
    const events = await listReportEvents(w.db, w.penerobos, ref, now);
    expect(events.map((e) => [e.type, e.fromStatus, e.toStatus, e.actorId])).toEqual([
      ["submitted", "draft", "submitted", w.penerobos.id],
      ["pulled_back", "submitted", "draft", w.penerobos.id],
    ]);
  });

  it("is final once the KI approves: only admin can open it again, and then the KI approves once more", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const { revision } = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await changeReport(w.db, w.ki, ref, { type: "approve", revision }, { now });
    await expect(changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now })).rejects.toThrow("hanya admin");
    await expect(changeReport(w.db, w.ki, ref, { type: "approve", revision }, { now })).rejects.toMatchObject({ code: "not_submitted" });
    await expect(saveReport(w.db, w.penerobos, ref, { totalJamaah: 1 }, now)).rejects.toMatchObject({ code: "not_editable" });
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      await expect(changeReport(w.db, viewer, ref, { type: "reopen" }, { now })).rejects.toThrow(ForbiddenError);
    }
    await changeReport(w.db, w.admin, ref, { type: "reopen", note: "Salah ketik" }, { now });
    await saveReport(w.db, w.penerobos, ref, { totalJamaah: 201 }, now);
    const again = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    const done = await changeReport(w.db, w.ki, ref, { type: "approve", revision: again.revision }, { now });
    expect(done).toMatchObject({ state: "approved", approvedAt: now });
  });
});

describe("months", () => {
  it("starts at the first month and refuses earlier and future ones for filling in", async () => {
    await expect(getPeriod(w.db, { year: 2026, month: 11 }, now)).rejects.toThrow(NotFoundError);
    const may = { ...ref, month: { year: 2027, month: 5 } };
    expect((await getReport(w.db, w.penerobos, may, now)).state).toBe("upcoming");
    await expect(saveReport(w.db, w.penerobos, may, { totalJamaah: 1 }, now)).rejects.toMatchObject({ code: "upcoming" });
    expect(await getEarlierReport(w.db, w.penerobos, { ...ref, month: { year: 2026, month: 12 } }, 1, now)).toBeNull();
  });

  it("opens last month and this month, and works on the next deadline", async () => {
    expect((await listOpenPeriods(w.db, now)).map((p) => p.key)).toEqual(["2027-02", "2027-03", "2027-04"]);
    expect((await currentPeriod(w.db, now))?.key).toBe("2027-03");
    const later = new Date("2027-04-09T00:00:00Z");
    expect((await listOpenPeriods(w.db, later)).map((p) => p.key)).toEqual(["2027-03", "2027-04"]);
    expect((await currentPeriod(w.db, later))?.key).toBe("2027-04");
  });

  it("closes with the next month's deadline, or earlier when admin closes it", async () => {
    const p = await getPeriod(w.db, month, now);
    expect(p.closesAt.toISOString()).toBe("2027-05-07T13:59:00.000Z");
    await w.db.update(periods).set({ closedAt: now }).where(eq(periods.id, p.id));
    await expect(saveReport(w.db, w.penerobos, ref, { totalJamaah: 1 }, now)).rejects.toMatchObject({ code: "closed" });
  });
});

it("seeds example data once", async () => {
  const db = await testDb();
  expect(await seedIfEmpty(db)).toBe(true);
  expect(await seedIfEmpty(db)).toBe(false);
  expect((await getSettings(db)).whatsappSending).toBe(false);
});

it("seeds at any time of the month", async () => {
  for (const moment of ["2027-01-01T00:00:00Z", "2027-01-07T13:30:00Z", "2027-01-31T12:30:00Z"]) {
    await expect(seedIfEmpty(await testDb(), new Date(moment))).resolves.toBe(true);
  }
});
