import { describe, expect, it } from "vitest";
import {
  addMonths,
  daysUntil,
  deadlineText,
  formatDateTime,
  fromWallClock,
  monthLabel,
  monthOpensAt,
  parseMonthKey,
  SYDNEY,
} from "@/lib/time";
import { defaultDeadline } from "@/lib/data/periods";

const settings = { deadlineDay: 7, deadlineTime: "23:59" };

describe("Sydney time", () => {
  it("follows daylight saving", () => {
    expect(monthOpensAt({ year: 2027, month: 1 }).toISOString()).toBe("2026-12-31T13:00:00.000Z");
    expect(monthOpensAt({ year: 2027, month: 7 }).toISOString()).toBe("2027-06-30T14:00:00.000Z");
    // Clocks go back on 4 April 2027.
    expect(fromWallClock({ year: 2027, month: 4, day: 4, hour: 20, minute: 0 }, SYDNEY).toISOString()).toBe("2027-04-04T10:00:00.000Z");
  });

  it("puts the default deadline on the 7th of the next month, also across the year", () => {
    expect(defaultDeadline({ year: 2026, month: 12 }, settings).toISOString()).toBe("2027-01-07T12:59:00.000Z");
  });

  it("counts calendar days", () => {
    const deadline = defaultDeadline({ year: 2026, month: 12 }, settings);
    expect(daysUntil(deadline, new Date("2027-01-04T13:30:00Z"))).toBe(2);
    expect(daysUntil(deadline, new Date("2027-01-04T12:30:00Z"))).toBe(3);
  });

  it("writes the deadline in Indonesian", () => {
    const deadline = defaultDeadline({ year: 2026, month: 12 }, settings);
    expect(deadlineText(deadline, new Date("2027-01-04T12:30:00Z"))).toBe(
      "Batas kirim Kamis 7 Januari, 23.59 waktu Sydney. Masih 3 hari.",
    );
    expect(deadlineText(deadline, new Date("2027-01-07T12:00:00Z"))).toContain("Hari ini terakhir.");
    expect(deadlineText(deadline, new Date("2027-01-07T12:59:00Z"))).toContain("sudah lewat");
  });
});

it("shows a moment in the kelompok's own time", () => {
  const moment = new Date("2027-01-10T01:05:00Z");
  expect(formatDateTime(moment, SYDNEY)).toBe("Minggu 10 Januari, 12.05");
  expect(formatDateTime(moment, "Australia/Brisbane")).toBe("Minggu 10 Januari, 11.05");
  expect(formatDateTime(moment, "Pacific/Auckland")).toBe("Minggu 10 Januari, 14.05");
});

it("handles months", () => {
  expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  expect(addMonths({ year: 2027, month: 1 }, -13)).toEqual({ year: 2025, month: 12 });
  expect(monthLabel({ year: 2027, month: 3 })).toBe("Maret 2027");
  expect(parseMonthKey("2027-03")).toEqual({ year: 2027, month: 3 });
  for (const wrong of ["2027-13", "2027-3", "1999-01", "x"]) expect(parseMonthKey(wrong)).toBeNull();
});
