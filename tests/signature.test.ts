import { inspect } from "node:util";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { setAccountBlocked } from "@/lib/data/accounts";
import { reopenReport } from "@/lib/data/admin-home";
import { changeReport, getReport, listReportEvents, saveReport } from "@/lib/data/reports";
import { setSystemLocked } from "@/lib/data/settings";
import { getSheet } from "@/lib/data/sheet";
import { reports, reportSignatures, users } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { isSigned, signatureSchema, signatureView, strokePath, type Signature } from "@/lib/report/signature";
import { COMPLETE, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
const OTHER: Signature = [[200, 100, 700, 400]];
let w: Awaited<ReturnType<typeof testWorld>>;
let ref: { kelompokId: number; month: typeof month };
let revision: number;

const send = async (at = now) => {
  ({ revision } = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: at }));
};
const approve = (viewer: Viewer = w.ki, signature: Signature = SIGNATURE, at = now) =>
  changeReport(w.db, viewer, ref, { type: "approve", revision, signature }, { now: at });
const signed = async (viewer: Viewer = w.ki) => (await getSheet(w.db, viewer, ref, minutes(60))).signed;
const stored = () => w.db.select().from(reportSignatures);

beforeEach(async () => {
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
  await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
  await send();
});

describe("a drawing", () => {
  it("is a signature when it is more than a dot", () => {
    for (const nothing of [[], [[500, 250]], [[500, 250, 504, 252, 498, 249]], [[10, 10], [60, 50]]]) expect(isSigned(nothing)).toBe(false);
    for (const enough of [SIGNATURE, [[100, 250, 900, 250]], [[400, 100, 600, 400], [600, 100, 400, 400]]]) expect(isSigned(enough)).toBe(true);
  });

  it("is made of numbers in the box and nothing else", () => {
    expect(signatureSchema.parse(SIGNATURE)).toEqual(SIGNATURE);
    const wrong = [
      '<svg onload="alert(1)">',
      [["100", 200]],
      [['0"/><script>alert(1)</script>', 1]],
      [[100, 200, 300]],
      [[100, 501]],
      [[-1, 0]],
      [[1.5, 2]],
      [[Number.NaN, 1]],
      [[]],
      [{ x: 1, y: 2 }],
      Array.from({ length: 201 }, () => [1, 1]),
      [Array.from({ length: 16_002 }, () => 1)],
    ];
    for (const value of wrong) expect(signatureSchema.safeParse(value).success, JSON.stringify(value).slice(0, 60)).toBe(false);
    expect(strokePath([1, 2, 30, 40, 50, 60])).toBe("M1 2Q30 40 40 50L50 60");
    expect(strokePath([1, 2])).toBe("M1 2h0");
    expect(signatureView(SIGNATURE)).toBe("88 108 774 304");
  });
});

describe("approving", () => {
  it("needs a signature", async () => {
    for (const nothing of [[], [[500, 250]]]) await expect(approve(w.ki, nothing)).rejects.toMatchObject({ code: "signature_required" });
    expect((await getReport(w.db, w.ki, ref, now)).state).toBe("submitted");
    expect(await stored()).toEqual([]);
  });

  it("is refused to everyone but the KI of this kelompok, and to him while the system is locked", async () => {
    for (const viewer of [w.admin, w.penerobos, w.ku, w.desa]) await expect(approve(viewer)).rejects.toThrow(ForbiddenError);
    await expect(approve(w.kiDua)).rejects.toThrow(NotFoundError);
    await setSystemLocked(w.db, w.admin, true);
    await expect(approve()).rejects.toThrow("dikunci admin");
    expect(await stored()).toEqual([]);
    expect((await getReport(w.db, w.ki, ref, now)).state).toBe("submitted");
  });

  it("happens once when it is sent twice, with the first signature", async () => {
    await Promise.all([approve(), approve()]);
    await approve(w.ki, OTHER, minutes(5));
    expect((await listReportEvents(w.db, w.ki, ref, now)).map((e) => e.type)).toEqual(["submitted", "approved"]);
    expect(await getReport(w.db, w.ki, ref, now)).toMatchObject({ state: "approved", approvedAt: now });
    expect((await signed())?.signature).toEqual(SIGNATURE);
  });

  it("keeps the drawing out of the error when it cannot be stored, and does not approve", async () => {
    await w.db.execute("alter table report_signatures add constraint full_up check (revision < 0)");
    const error = await approve().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(inspect(error, { depth: 9 })).toContain("23514");
    expect(inspect(error, { depth: 9 })).not.toContain("300,120");
    expect((await getReport(w.db, w.ki, ref, now)).state).toBe("submitted");
  });
});

describe("the signature under a report", () => {
  it("is there for whoever may open the approved report, with the name of that moment", async () => {
    await approve();
    await w.db.update(users).set({ name: "Nama baru" }).where(eq(users.id, w.ki.id));
    for (const viewer of [w.ki, w.penerobos, w.ku, w.desa, w.admin]) {
      expect(await signed(viewer)).toEqual({ name: w.ki.name, role: "ki", signature: SIGNATURE });
    }
    for (const viewer of [w.penerobosDua, w.kiDua]) await expect(signed(viewer)).rejects.toThrow(NotFoundError);
    expect(JSON.stringify(await getReport(w.db, w.ki, ref, now))).not.toContain("signature");
  });

  it("goes when admin opens the report again, and the KI signs the new version", async () => {
    await approve();
    await reopenReport(w.db, w.admin, ref, "Salah ketik", minutes(10));
    expect(await signed()).toBeNull();
    expect(await stored()).toEqual([]);
    await send(minutes(20));
    expect(await signed()).toBeNull();
    await expect(approve(w.ki, [], minutes(30))).rejects.toMatchObject({ code: "signature_required" });
    await approve(w.ki, OTHER, minutes(30));
    expect((await signed())?.signature).toEqual(OTHER);
  });

  it("does not count for another version or another approval than its own", async () => {
    await approve();
    await w.db.update(reports).set({ approvedAt: minutes(3) });
    expect(await signed()).toBeNull();
    await w.db.update(reports).set({ approvedAt: now, revision: revision + 1 });
    expect(await signed()).toBeNull();
    await w.db.update(reports).set({ revision });
    expect(await signed()).not.toBeNull();
  });

  it("is not needed to return a report, and an older approval has none", async () => {
    await changeReport(w.db, w.ki, ref, { type: "return", revision, note: "Cek balita." }, { now });
    await send(minutes(1));
    await approve(w.ki, SIGNATURE, minutes(2));
    await w.db.delete(reportSignatures);
    expect(await signed()).toBeNull();
    expect((await getSheet(w.db, w.desa, ref, minutes(3))).report.state).toBe("approved");
  });
});

it("blocking the KI ends his session, and his signature stays under what he approved", async () => {
  await approve();
  await setAccountBlocked(w.db, w.admin, w.ki.id, true);
  expect(await signed(w.desa)).toEqual({ name: w.ki.name, role: "ki", signature: SIGNATURE });
});
