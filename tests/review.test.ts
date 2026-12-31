import { beforeEach, describe, expect, it } from "vitest";
import { reopenReport } from "@/lib/data/admin-home";
import { listPeriods, reopenMonth } from "@/lib/data/periods";
import { changeReport, editReport, getReport, listKelompokReports, listReportEvents, saveReport } from "@/lib/data/reports";
import { periods } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError, RuleError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { absensiNote, changeFrom, changeText, earlierReports, earlierText, itemHeadline, movedText } from "@/lib/report/compare";
import { offers, reopenedNotice, reportLead, reportTitle, reportToShow } from "@/lib/report/overview";
import { safePath, withReturn } from "@/lib/routes";
import { COMPLETE, figures, reportRow, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
let w: Awaited<ReturnType<typeof testWorld>>;
let ref: { kelompokId: number; month: typeof month };

beforeEach(async () => {
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
});

const view = (viewer: Viewer, at = now) => getReport(w.db, viewer, ref, at);
const send = async (at = now) => changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: at });

describe("editing together", () => {
  it("keeps both people's fields and reports a clash without overwriting", async () => {
    await editReport(w.db, w.penerobos, ref, { totalJamaah: 120, izinPct: 5 }, { totalJamaah: [null], izinPct: [null] }, now);
    const { report, conflicts } = await editReport(w.db, w.ku, ref, { izinPct: 9, balita: 11 }, { izinPct: [null], balita: [null] }, now);
    expect(conflicts).toEqual(["izinPct"]);
    expect(report.figures).toMatchObject({ totalJamaah: 120, izinPct: 5, balita: 11 });
  });

  it("does not count a repeated or empty save as a change", async () => {
    const first = await editReport(w.db, w.penerobos, ref, { balita: 3 }, { balita: [null] }, now);
    const again = await editReport(w.db, w.penerobos, ref, { balita: 3 }, { balita: [null] }, now);
    const empty = await editReport(w.db, w.penerobos, ref, {}, {}, now);
    expect([again.report.revision, empty.report.revision]).toEqual([first.report.revision, first.report.revision]);
  });

  it("two saves at the same moment both arrive", async () => {
    await Promise.all([
      editReport(w.db, w.penerobos, ref, { dewasaLaki: 1 }, { dewasaLaki: [null] }, now),
      editReport(w.db, w.ku, ref, { dewasaWanita: 2 }, { dewasaWanita: [null] }, now),
    ]);
    expect((await view(w.ku)).figures).toMatchObject({ dewasaLaki: 1, dewasaWanita: 2 });
  });

  it("is only for those who fill in this kelompok's report, while it is open", async () => {
    const edit = (viewer: Viewer) => editReport(w.db, viewer, ref, { balita: 1 }, { balita: [null] }, now);
    for (const viewer of [w.ki, w.desa, w.admin]) await expect(edit(viewer)).rejects.toThrow(ForbiddenError);
    for (const viewer of [w.penerobosDua, w.kiDua]) await expect(edit(viewer)).rejects.toThrow(NotFoundError);
    expect(await reportRow(w.db, w.satu.id)).toBeUndefined();
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    await send();
    await expect(edit(w.penerobos)).rejects.toThrow(RuleError);
  });
});

describe("from empty to approved", () => {
  it("sends only the version on the penerobos's screen", async () => {
    const seen = await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    await saveReport(w.db, w.ku, ref, { infaqPct: 70 }, now);
    const submit = (revision: number) => changeReport(w.db, w.penerobos, ref, { type: "submit", revision }, { now });
    await expect(submit(seen.revision)).rejects.toMatchObject({ code: "changed" });
    await expect(submit(seen.revision + 1)).resolves.toMatchObject({ state: "submitted" });
  });

  it("offers each person the right next step all the way", async () => {
    const can = async (viewer: Viewer, at = now) => offers(await view(viewer, at), viewer);
    const nothing = { fill: false, send: false, pullBack: false, passOn: false, review: false, reopen: false };

    expect(await can(w.penerobos)).toEqual({ ...nothing, fill: true });
    await saveReport(w.db, w.ku, ref, COMPLETE, now);
    expect(await can(w.penerobos)).toEqual({ ...nothing, fill: true, send: true });
    expect(await can(w.ku)).toEqual({ ...nothing, fill: true });
    expect(await can(w.ki)).toEqual(nothing);

    const first = await send();
    expect(await can(w.penerobos)).toEqual({ ...nothing, pullBack: true, passOn: true });
    expect(await can(w.ku)).toEqual(nothing);
    expect(await can(w.ki)).toEqual({ ...nothing, review: true });
    for (const viewer of [w.desa, w.admin]) expect(await can(viewer)).toEqual(nothing);

    await changeReport(w.db, w.ki, ref, { type: "return", revision: first.revision, note: "Cek absensi." }, { now });
    expect((await view(w.penerobos)).returnNote).toBe("Cek absensi.");
    expect(await can(w.penerobos)).toEqual({ ...nothing, fill: true, send: true });

    await saveReport(w.db, w.penerobos, ref, { hadirPct: 81 }, now);
    const second = await send();
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: second.revision, signature: SIGNATURE }, { now });
    expect(await can(w.ki)).toEqual(nothing);
    for (const viewer of [w.penerobos, w.ku, w.desa]) expect(await can(viewer)).toEqual(nothing);
    expect(await can(w.admin)).toEqual({ ...nothing, reopen: true });

    const events = await listReportEvents(w.db, w.penerobos, ref, now);
    expect(events.map((e) => [e.type, e.actorName])).toEqual([
      ["submitted", w.penerobos.name],
      ["returned", w.ki.name],
      ["submitted", w.penerobos.name],
      ["approved", w.ki.name],
    ]);
    await expect(listReportEvents(w.db, w.desa, ref, now)).rejects.toThrow(ForbiddenError);
  });

  it("words the page for each state and person", async () => {
    const text = async (viewer: Viewer, at = now) => {
      const r = await view(viewer, at);
      return [reportTitle(r, viewer), reportLead(r, at)];
    };
    expect((await text(w.penerobos))[0]).toBe("Laporan Maret 2027 belum diisi");
    await saveReport(w.db, w.penerobos, ref, { ...COMPLETE, infaqPct: null }, now);
    expect((await text(w.penerobos))[0]).toBe("Tinggal 1 lagi, lalu kirim");
    expect((await text(w.ki))[0]).toBe("Laporan belum dikirim ke Anda");
    expect((await text(w.penerobos, new Date("2027-04-20T00:00:00Z")))[1]).toContain("Masih bisa dikirim sampai");
    expect((await text(w.penerobos, new Date("2027-06-01T00:00:00Z")))[0]).toBe("Maret 2027 sudah ditutup");
    await saveReport(w.db, w.penerobos, ref, { infaqPct: 90 }, now);
    expect((await text(w.ku))[0]).toBe("Semua terisi, tunggu dikirim penerobos");
    const sent = await send();
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now });
    expect((await text(w.penerobos))[1]).toContain("terkunci, hanya admin yang bisa membukanya");
  });

  it("says that admin opened a report again, why, and what it still needs", async () => {
    const minute = (n: number) => new Date(now.getTime() + n * 60_000);
    const notice = async (viewer: Viewer) => reopenedNotice((await view(viewer)).state, await listReportEvents(w.db, viewer, ref, now));
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const approve = async (at: Date) => changeReport(w.db, w.ki, ref, { type: "approve", revision: (await send(at)).revision, signature: SIGNATURE }, { now: at });
    await approve(now);
    expect(await notice(w.penerobos)).toBeNull();

    await reopenReport(w.db, w.admin, ref, "Jumlah balita salah", minute(1));
    expect(reportTitle(await view(w.penerobos), w.penerobos)).toBe("Laporan dibuka lagi oleh admin");
    expect(reportTitle(await view(w.ki), w.ki)).toBe("Laporan belum dikirim ke Anda");
    for (const viewer of [w.penerobos, w.ku, w.ki]) {
      expect(await notice(viewer)).toMatchObject({ title: "Perlu dikirim dan ditandatangani lagi", reason: "Jumlah balita salah" });
    }

    await approve(minute(2));
    expect(await notice(w.penerobos)).toBeNull();
    await changeReport(w.db, w.admin, ref, { type: "reopen" }, { now: minute(3) });
    expect(await notice(w.penerobos)).toMatchObject({ title: "Perlu dikirim dan ditandatangani lagi", reason: null });
  });

  it("does not speak of an earlier approval when the reopened report never had one", async () => {
    const later = new Date("2027-06-01T00:00:00Z");
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    await reopenReport(w.db, w.admin, ref, "Belum sempat dikirim", later);
    const events = await listReportEvents(w.db, w.penerobos, ref, later);
    expect(reopenedNotice((await view(w.penerobos, later)).state, events)).toMatchObject({ title: "Perlu dikirim ke KI", reason: "Belum sempat dikirim" });
  });
});

describe("months", () => {
  it("lists every month from the first to now, once, and only for people who may see it", async () => {
    const [a, b] = await Promise.all([listPeriods(w.db, now), listPeriods(w.db, now)]);
    expect(a.map((p) => p.key)).toEqual(["2027-01", "2027-02", "2027-03", "2027-04"]);
    expect(b).toEqual(a);
    expect(await w.db.select().from(periods)).toHaveLength(4);

    await saveReport(w.db, w.penerobos, ref, { balita: 4 }, now);
    const all = await listKelompokReports(w.db, w.penerobos, w.satu.id, now);
    expect(all.map((r) => r.state)).toEqual(["closed", "draft", "draft", "draft"]);
    expect(all[2]?.figures?.balita).toBe(4);
    expect((await listKelompokReports(w.db, w.desa, w.satu.id, now))[2]?.figures).toBeNull();
    await expect(listKelompokReports(w.db, w.penerobosDua, w.satu.id, now)).rejects.toThrow(NotFoundError);
  });
});

describe("the month a kelompok's home opens on", () => {
  const june = new Date("2027-06-10T00:00:00Z");
  const shown = async (viewer: Viewer, at: Date) => {
    const r = reportToShow(await listKelompokReports(w.db, viewer, w.satu.id, at), at);
    return r && [r.period.key, r.state];
  };

  it("is the oldest open month that is not approved, then the newest", async () => {
    expect(await shown(w.penerobos, now)).toEqual(["2027-02", "draft"]);
    expect(await shown(w.penerobos, june)).toEqual(["2027-05", "draft"]);
    for (const m of [5, 6]) {
      const at = { kelompokId: w.satu.id, month: { year: 2027, month: m } };
      await saveReport(w.db, w.penerobos, at, COMPLETE, june);
      const sent = await changeReport(w.db, w.penerobos, at, { type: "submit" }, { now: june });
      expect(await shown(w.penerobos, june)).toEqual([`2027-0${m}`, "submitted"]);
      await changeReport(w.db, w.ki, at, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now: june });
    }
    expect(await shown(w.penerobos, june)).toEqual(["2027-06", "approved"]);
  });

  it("is a closed month's report that admin reopened, until it is sent", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    expect(await shown(w.penerobos, june)).toEqual(["2027-05", "draft"]);
    expect(offers(await view(w.admin, june), w.admin).reopen).toBe(true);
    await reopenReport(w.db, w.admin, ref, "Salah angka", june);
    for (const viewer of [w.penerobos, w.ku]) expect(await shown(viewer, june)).toEqual(["2027-03", "reopened"]);
    expect(reportLead(await view(w.penerobos, june), june)).toContain("masih bisa diperbaiki");
    await send(june);
    expect(await shown(w.penerobos, june)).toEqual(["2027-05", "draft"]);
  });

  it("is a report the KI returned after its month closed", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const sent = await send();
    expect(await shown(w.penerobos, june)).toEqual(["2027-05", "draft"]);
    await changeReport(w.db, w.ki, ref, { type: "return", revision: sent.revision, note: "Cek absensi." }, { now: june });
    expect(await shown(w.penerobos, june)).toEqual(["2027-03", "returned"]);
    expect(offers(await view(w.penerobos, june), w.penerobos)).toMatchObject({ fill: true, send: true });
  });

  it("is a month admin reopened until a date", async () => {
    await listPeriods(w.db, june);
    await reopenMonth(w.db, w.admin, month, new Date("2027-06-20T00:00:00Z"), june);
    expect(await shown(w.penerobos, june)).toEqual(["2027-03", "draft"]);
    expect(await shown(w.penerobos, new Date("2027-06-21T00:00:00Z"))).toEqual(["2027-05", "draft"]);
  });
});

describe("comparing", () => {
  const february = { name: "Februari", figures: figures({ ...COMPLETE, hadirPct: 76, infaqPct: 84.5, dewasaLaki: 69 }) };

  it("says how figures moved, and nothing without data", () => {
    const r = figures(COMPLETE);
    expect(itemHeadline(r, "absensi", february)).toEqual({ value: "80% hadir", note: "160 orang, naik 4 poin dari Februari" });
    expect(itemHeadline(r, "infaq", february)?.note).toBe("135 orang, naik 5,5 poin dari Februari");
    expect(itemHeadline(r, "sensus", february)).toEqual({ value: "200 jiwa", note: "naik 1 (0,5%) dari Februari" });
    expect(itemHeadline(r, "sensus", null)).toEqual({ value: "200 jiwa", note: null });
    expect(itemHeadline(r, "kendala", february)?.value).toBe("Belum ada");
    expect(itemHeadline(figures(), "absensi", february)).toBeNull();
    expect(earlierText("percent", 48, february, (f) => f.hadirPct)).toBe("Februari 76%, turun 28 poin");
    expect(earlierText("percent", null, february, (f) => f.hadirPct)).toBe("Februari 76%");
    expect(earlierText("percent", 48, { name: "Maret 2026", figures: figures() }, (f) => f.hadirPct)).toBeNull();
  });

  it("praises absensi only when all of it is there and nothing needs a second look", () => {
    const [full, last] = [figures(COMPLETE), { name: "Februari", figures: figures(COMPLETE) }];
    expect(absensiNote(full, last, true)).toBe("Jumlahnya sudah pas. Tidak jauh beda dari Februari.");
    expect(absensiNote({ ...full, izinPct: 9 }, last, true)).toBe("Tidak jauh beda dari Februari.");
    expect(absensiNote(full, null, true)).toBe("Jumlahnya sudah pas. Belum ada bulan lalu yang disetujui untuk dibandingkan.");
    expect(absensiNote({ ...full, hadirPct: 40 }, last, false)).toBeNull();
    // 80 + 20 is already 100, but tanpa keterangan is still empty.
    expect(absensiNote({ ...full, izinPct: 15, tanpaKeteranganPct: null }, last, true)).toBeNull();
    expect(absensiNote(figures(), null, true)).toBe("Belum ada bulan lalu yang disetujui untuk dibandingkan.");
  });

  it("says in one sentence what moved", () => {
    expect(movedText("percent", 48, 76)).toBe("turun dari 76% ke 48%");
    expect(movedText("sensus", 175, 135)).toBe("naik dari 135 ke 175, bertambah 40 jiwa (29,6%)");
    expect(movedText("sensus", 60, 100)).toBe("turun dari 100 ke 60, berkurang 40 jiwa (40%)");
    expect(movedText("sensus", 12, 0)).toBe("naik dari 0 ke 12, bertambah 12 jiwa");
    expect(movedText("count", 5, 5)).toBeNull();
  });

  it("gives the change in sensus as a percentage too", () => {
    expect(changeFrom("sensus", 136, 135, "November")).toBe("naik 1 (0,7%) dari November");
    expect(changeFrom("sensus", 98, 100, "November")).toBe("turun 2 (2%) dari November");
    expect(changeFrom("sensus", 105, 100, "Desember 2025")).toBe("naik 5 (5%) dari Desember 2025");
    expect(changeFrom("sensus", 136, 136, "November")).toBe("sama seperti November");
    expect(changeText("sensus", 5, 0)).toBe("naik 5");
    expect(changeText("sensus", 5001, 5000)).toBe("naik 1 (<0,1%)");
    expect(changeText("sensus", 136, null)).toBeNull();
    expect(changeText("count", 136, 135)).toBe("naik 1");
  });

  it("uses an earlier month only once the KI has approved it", async () => {
    const previous = async (viewer: Viewer) => {
      const all = await listKelompokReports(w.db, viewer, w.satu.id, now);
      const report = all.find((r) => r.period.key === "2027-04");
      return report && earlierReports(report, all).previous;
    };
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    for (const viewer of [w.penerobos, w.ki, w.admin]) expect(await previous(viewer)).toBeNull();
    const sent = await send();
    for (const viewer of [w.penerobos, w.ki, w.admin]) expect(await previous(viewer)).toBeNull();
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now });
    for (const viewer of [w.penerobos, w.ki, w.admin, w.desa]) expect(await previous(viewer)).toMatchObject({ name: "Maret" });
    await reopenReport(w.db, w.admin, ref, "Salah angka", now);
    expect(await previous(w.ki)).toBeNull();
  });
});

it("only returns to pages of this app after login", () => {
  expect(safePath("/reports/satu/2027-03?x=1")).toBe("/reports/satu/2027-03?x=1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "/", "", null, 3]) {
    expect(safePath(bad)).toBeNull();
  }
  expect(withReturn("/login", "/reports/satu/2027-03")).toBe("/login?continue=%2Freports%2Fsatu%2F2027-03");
  expect(withReturn("/login", "//evil.example")).toBe("/login");
});
