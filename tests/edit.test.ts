import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveQueue, type SaveAnswer, type SaveRequest } from "@/components/report/save-queue";
import { both } from "@/lib/language";
import { mergeEdit, type Bases, type Edit } from "@/lib/report/edit";
import { splitPoints } from "@/lib/report/points";
import { figuresOf, nextItem, parseStep, stepOf } from "@/lib/report/steps";
import type { ReportFigures } from "@/lib/report/types";
import { COMPLETE, figures } from "./helpers";

describe("merging an edit", () => {
  const stored = figures({ hadirPct: 50, izinPct: 10, kendala: { none: false, points: ["a"] } });

  it("writes what nobody else touched and reports the rest", () => {
    const edit = { hadirPct: 60, izinPct: 20 };
    expect(mergeEdit(stored, edit, { hadirPct: [50], izinPct: [5] })).toEqual({ write: { hadirPct: 60 }, conflicts: ["izinPct"] });
  });

  it("accepts any value the editor sent before, and compares lists by content", () => {
    expect(mergeEdit(stored, { hadirPct: 70 }, { hadirPct: [null, 50] }).conflicts).toEqual([]);
    const kendala = { none: false, points: ["a", "b"] };
    expect(mergeEdit(stored, { kendala }, { kendala: [{ none: false, points: ["a"] }] }).write).toEqual({ kendala });
    expect(mergeEdit(stored, { kendala }, { kendala: [{ none: false, points: [] }] }).conflicts).toEqual(["kendala"]);
  });

  it("does nothing when the value is already there, and refuses when the editor's base is unknown", () => {
    expect(mergeEdit(stored, { hadirPct: 50 }, {})).toEqual({ write: {}, conflicts: [] });
    expect(mergeEdit(stored, { hadirPct: 51 }, {}).conflicts).toEqual(["hadirPct"]);
  });
});

describe("the save queue", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A server with one report, that can lose the request or only the answer. */
  function server(start: Partial<ReportFigures> = {}) {
    const s = {
      figures: figures(start),
      revision: 1,
      mode: "up" as "up" | "down" | "answer_lost" | SaveAnswer,
      requests: [] as SaveRequest[],
      other(edit: Edit) {
        s.figures = { ...s.figures, ...edit };
        s.revision++;
      },
      async send(request: SaveRequest): Promise<SaveAnswer> {
        s.requests.push(structuredClone(request));
        if (s.mode === "down") return { kind: "unreachable" };
        if (typeof s.mode === "object") return s.mode;
        const { write, conflicts } = mergeEdit(s.figures, request.patch, request.bases as Bases);
        if (Object.keys(write).length) s.other(write);
        if (s.mode === "answer_lost") return { kind: "unreachable" };
        return { kind: "saved", figures: s.figures, revision: s.revision, state: "draft", conflicts };
      },
    };
    return s;
  }
  function device() {
    let text: string | null = null;
    return { load: () => text, store: (t: string | null) => void (text = t), read: () => text };
  }
  const open = (s: ReturnType<typeof server>, d = device()) =>
    new SaveQueue({ figures: s.figures, revision: s.revision, state: "draft" }, { send: s.send, load: d.load, store: d.store });

  it("waits for a pause in typing, then sends only what changed", async () => {
    const s = server();
    const q = open(s);
    q.set("hadirPct", 4);
    q.set("hadirPct", 48);
    expect(q.view()).toMatchObject({ status: "saving", unsaved: ["hadirPct"], figures: { hadirPct: 48 } });
    await vi.advanceTimersByTimeAsync(700);
    expect(s.requests).toEqual([{ patch: { hadirPct: 48 }, bases: { hadirPct: [null] } }]);
    expect(q.view()).toMatchObject({ status: "saved", unsaved: [] });
  });

  it("keeps changes on the device without a connection, and sends them after a restart", async () => {
    const s = server();
    const d = device();
    s.mode = "down";
    const before = open(s, d);
    before.set("totalJamaah", 125);
    await vi.advanceTimersByTimeAsync(700);
    expect(before.view()).toMatchObject({ status: "unreachable", figures: { totalJamaah: 125 } });

    s.mode = "up";
    const after = open(s, d);
    expect(after.view().figures.totalJamaah).toBe(125);
    expect(await after.flush()).toBe(true);
    expect(s.figures.totalJamaah).toBe(125);
    expect(d.read()).toBeNull();
  });

  it("retries by itself", async () => {
    const s = server();
    const q = open(s);
    s.mode = "down";
    q.set("balita", 11);
    await vi.advanceTimersByTimeAsync(700);
    s.mode = "up";
    await vi.advanceTimersByTimeAsync(2_100);
    expect(s.figures.balita).toBe(11);
    expect(q.view().status).toBe("saved");
  });

  it("does not take its own earlier value for someone else's when the answer was lost", async () => {
    const s = server({ hadirPct: 40 });
    const q = open(s);
    s.mode = "answer_lost";
    q.set("hadirPct", 50);
    await q.flush();
    s.mode = "up";
    q.set("hadirPct", 60);
    expect(await q.flush()).toBe(true);
    expect(s.figures.hadirPct).toBe(60);
    // Back to the first value after a lost answer still has to be sent.
    s.mode = "answer_lost";
    q.set("hadirPct", 70);
    await q.flush();
    s.mode = "up";
    q.set("hadirPct", 60);
    await q.flush();
    expect(s.figures.hadirPct).toBe(60);
  });

  it("merges two people in different fields", async () => {
    const s = server();
    const [a, b] = [open(s), open(s)];
    a.set("dewasaLaki", 44);
    b.set("dewasaWanita", 47);
    await Promise.all([a.flush(), b.flush()]);
    await a.sync();
    expect(a.view().figures).toMatchObject({ dewasaLaki: 44, dewasaWanita: 47 });
    expect(a.view().conflicts).toEqual([]);
  });

  it("asks when two people change the same field, and overwrites only after a choice", async () => {
    const s = server();
    const [a, b, c] = [open(s), open(s), open(s)];
    a.set("izinPct", 10);
    await a.flush();
    b.set("izinPct", 20);
    c.set("izinPct", 30);
    expect(await b.flush()).toBe(false);
    await c.flush();
    expect(s.figures.izinPct).toBe(10);
    expect(b.view()).toMatchObject({ conflicts: ["izinPct"], figures: { izinPct: 20 }, stored: { izinPct: 10 } });
    b.resolve("izinPct", "mine");
    expect(await b.flush()).toBe(true);
    expect(s.figures.izinPct).toBe(20);
    c.resolve("izinPct", "stored");
    await c.sync();
    expect(c.view()).toMatchObject({ conflicts: [], unsaved: [], figures: { izinPct: 20 } });
    expect(s.figures.izinPct).toBe(20);
  });

  it("stops when the report was sent meanwhile, and keeps the text until it is thrown away", async () => {
    const s = server();
    const d = device();
    const q = open(s, d);
    const message = both("Laporan sedang tidak bisa diubah.", "The report cannot be changed right now.");
    s.mode = { kind: "refused", message };
    q.set("absensiRemarks", "Mudik");
    await q.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(s.requests.filter((r) => "absensiRemarks" in r.patch)).toHaveLength(1);
    expect(q.view()).toMatchObject({ status: "refused", message, figures: { absensiRemarks: "Mudik" } });
    q.discard();
    expect(q.view()).toMatchObject({ status: "saved", figures: { absensiRemarks: null } });
    expect(d.read()).toBeNull();
  });

  it("ignores broken data on the device", () => {
    const s = server();
    for (const text of ["{", "null", '{"hadirPct":1}', '{"nope":{"value":1,"bases":[]}}']) {
      expect(new SaveQueue({ figures: s.figures, revision: 1, state: "draft" }, { send: s.send, load: () => text, store: () => {} }).view().unsaved).toEqual([]);
    }
  });
});

describe("the steps", () => {
  it("lead to the next unfinished item, and around", () => {
    const r = figures({ ...COMPLETE, kendala: { none: false, points: [] }, wajibInfaq: null });
    expect(nextItem(r, "absensi")).toBe("infaq");
    expect(nextItem(r, "infaq")).toBe("kendala");
    expect(nextItem(r, "usulan")).toBe("infaq");
    expect(nextItem(figures(COMPLETE), "absensi")).toBeNull();
  });

  it("open the first unfinished item for an unknown address", () => {
    expect(parseStep(null, figures({ ...COMPLETE, infaqPct: null }))).toBe("infaq");
    expect(parseStep("nope", figures(COMPLETE))).toBe("absensi");
    expect(parseStep("census", figures())).toBe("sensus");
  });

  it("ask for all of absensi on one screen, total first", () => {
    expect(figuresOf("absensi")).toEqual(["totalJamaah", "hadirPct", "terlambatPct", "izinPct", "tanpaKeteranganPct"]);
    for (const field of [...figuresOf("absensi"), "absensiRemarks", "absensiSum"] as const) expect(stepOf(field)).toBe("absensi");
    expect(stepOf("wajibInfaq")).toBe("infaq");
    expect(stepOf("sensusTotal")).toBe("sensus");
  });
});

it("says which pasted lines did not fit", () => {
  expect(splitPoints(["a", "b"], 5)).toEqual({ points: ["a", "b"], notice: null });
  const { points, notice } = splitPoints(["x".repeat(210), "b", "c"], 2);
  expect(points.map((p) => p.length)).toEqual([200, 1]);
  expect(notice).toContain("1 baris");
  expect(notice).toContain("200 huruf");
});
