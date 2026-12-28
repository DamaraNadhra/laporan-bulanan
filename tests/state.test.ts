import { describe, expect, it } from "vitest";
import { isLate, reportState, transition, type PeriodTimes, type ReportAction, type ReportTimes } from "@/lib/report/state";
import { SIGNATURE } from "./helpers";

const at = (iso: string) => new Date(`${iso}Z`);
const period: PeriodTimes = {
  opensAt: at("2027-03-01T00:00"),
  deadlineAt: at("2027-04-07T14:00"),
  closesAt: at("2027-05-07T14:00"),
};
const draft: ReportTimes = {
  status: "draft",
  revision: 3,
  submittedAt: null,
  approvedAt: null,
  openedAt: null,
  reopenedAt: null,
};
const during = at("2027-04-02T00:00");
const afterClose = at("2027-05-08T00:00");

function act(r: ReportTimes, action: ReportAction, now = during, complete = true) {
  const t = transition(r, period, action, { now, complete });
  if (!t.ok) throw new Error(t.reason);
  return { ...r, ...t.set, status: t.status } as ReportTimes;
}
const refused = (r: ReportTimes, action: ReportAction, now = during, complete = true) => {
  const t = transition(r, period, action, { now, complete });
  return t.ok ? null : t.reason;
};
const minutesAfter = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

const submitted = act(draft, { type: "submit" });
const approved = act(submitted, { type: "approve", revision: 3, signature: SIGNATURE });

describe("the usual way", () => {
  it("goes from draft to the KI to approved", () => {
    expect(reportState(draft, period, during)).toBe("draft");
    expect(reportState(submitted, period, during)).toBe("submitted");
    for (const at of [during, afterClose]) expect(reportState(approved, period, at)).toBe("approved");
  });

  it("cannot be sent incomplete, twice, or before the month starts", () => {
    expect(refused(draft, { type: "submit" }, during, false)).toBe("incomplete");
    expect(refused(submitted, { type: "submit" })).toBe("not_editable");
    expect(refused(draft, { type: "submit" }, at("2027-02-28T00:00"))).toBe("upcoming");
  });
});

describe("KI", () => {
  it("returns a report with a note, and it can be sent again", () => {
    const returned = act(submitted, { type: "return", revision: 3, note: "  Cek absensi. " });
    expect(returned).toMatchObject({ status: "returned", returnNote: "Cek absensi." });
    expect(reportState(returned, period, during)).toBe("returned");
    expect(act(returned, { type: "submit" })).toMatchObject({ status: "submitted", returnNote: null });
  });

  it("must write a note and can only decide on a sent report", () => {
    expect(refused(submitted, { type: "return", revision: 3, note: " " })).toBe("note_required");
    expect(refused(draft, { type: "approve", revision: 3, signature: SIGNATURE })).toBe("not_submitted");
    expect(refused(approved, { type: "return", revision: 3, note: "x" })).toBe("not_submitted");
  });

  it("cannot approve a version other than the one on the screen", () => {
    expect(refused(submitted, { type: "approve", revision: 2, signature: SIGNATURE })).toBe("changed");
    expect(refused(submitted, { type: "return", revision: 2, note: "x" })).toBe("changed");
  });
});

describe('"Perbaiki"', () => {
  it("takes a report back from the KI", () => {
    expect(reportState(act(submitted, { type: "pull_back" }), period, during)).toBe("draft");
  });

  it("does nothing once the KI has approved, not even at the same moment", () => {
    for (const r of [approved, draft]) expect(refused(r, { type: "pull_back" })).toBe("not_pullable");
    expect(refused(approved, { type: "approve", revision: 3, signature: SIGNATURE })).toBe("not_submitted");
  });
});

describe("closing and reopening", () => {
  it("closes an unsent report with its month", () => {
    expect(reportState(draft, period, afterClose)).toBe("closed");
    expect(refused(draft, { type: "submit" }, afterClose)).toBe("closed");
  });

  it("lets the KI finish a report sent before the month closed", () => {
    expect(act(submitted, { type: "approve", revision: 3, signature: SIGNATURE }, afterClose).status).toBe("approved");
    const returned = act(submitted, { type: "return", revision: 3, note: "x" }, afterClose);
    expect(reportState(returned, period, minutesAfter(afterClose, 1))).toBe("returned");
  });

  it("reopens an approved or closed report, which goes through the KI again", () => {
    expect(act(approved, { type: "reopen" })).toMatchObject({ status: "draft", approvedAt: null });
    for (const r of [approved, draft]) {
      const open = act(r, { type: "reopen", note: "Salah angka" }, afterClose);
      expect(reportState(open, period, afterClose)).toBe("reopened");
      const sent = act(open, { type: "submit" }, minutesAfter(afterClose, 5));
      expect(reportState(sent, period, afterClose)).toBe("submitted");
    }
    expect(refused(draft, { type: "reopen" })).toBe("not_locked");
    expect(refused(submitted, { type: "reopen" })).toBe("not_locked");
  });

  it("closes again a report that was reopened before the month closed and never sent", () => {
    const open = act(approved, { type: "reopen" });
    expect(reportState(open, period, afterClose)).toBe("closed");
  });
});

describe("late", () => {
  const passed = at("2027-04-08T00:00");
  it("means never sent before the deadline", () => {
    expect(isLate(draft, period, during)).toBe(false);
    expect(isLate(draft, period, passed)).toBe(true);
    expect(isLate(submitted, period, passed)).toBe(false);
    expect(isLate(act(approved, { type: "reopen" }, passed), period, passed)).toBe(false);
    expect(reportState(draft, period, passed)).toBe("draft");
  });
});
