import { absensi, change, sensusTotal } from "./calc";
import { ABSENSI_FIELDS, type AbsensiField, type ReportFigures } from "./types";
import { changeText } from "./compare";
import { formatNumber, formatPercent } from "./format";

/** When "Coba cek lagi" appears. It never blocks. */
export const WARNING_LIMITS = {
  /** A headcount moved by at least this many percent of last month... */
  countPercent: 25,
  /** ...and by at least this many people. */
  countPeople: 5,
  /** A percentage moved by at least this many points. */
  percentPoints: 20,
  /** The four absensi percentages are further than this from 100. */
  absensiSum: 2,
} as const;

export type WarningField = "totalJamaah" | AbsensiField | "absensiSum" | "wajibInfaq" | "infaqPct" | "sensusTotal";

export interface Warning {
  item: "absensi" | "infaq" | "sensus";
  field: WarningField;
  message: string;
}

/** How a warning names its figure. */
export const WARNING_NAME: Record<Exclude<WarningField, "absensiSum">, string> = {
  totalJamaah: "Total jamaah",
  hadirPct: "Hadir",
  terlambatPct: "Terlambat",
  izinPct: "Izin",
  tanpaKeteranganPct: "Tanpa keterangan",
  wajibInfaq: "Wajib infaq",
  infaqPct: "Infaq",
  sensusTotal: "Total sensus",
};

/**
 * Everything worth a second look, in form order. Works on a half-filled report.
 * `previous` is last month's approved report and its month name, or null when there is none.
 */
export function warnings(
  current: ReportFigures,
  previous: { figures: ReportFigures; monthName: string } | null,
): Warning[] {
  const found: Warning[] = [];
  const last = previous?.figures;

  const count = (item: Warning["item"], field: "totalJamaah" | "wajibInfaq" | "sensusTotal", now: number | null, before?: number | null) => {
    const c = change(now, before);
    if (!c || Math.abs(c.diff) < WARNING_LIMITS.countPeople) return;
    if (c.percent !== null && Math.abs(c.percent) < WARNING_LIMITS.countPercent) return;
    const verb = c.direction === "up" ? "naik" : "turun";
    const message =
      field === "sensusTotal"
        ? `${WARNING_NAME[field]} ${changeText("sensus", now, before)} dari ${formatNumber(c.from)} jiwa di ${previous?.monthName}.`
        : `${WARNING_NAME[field]} ${verb} ${formatNumber(Math.abs(c.diff))} orang dari ${previous?.monthName} (${formatNumber(c.from)}).`;
    found.push({ item, field, message });
  };
  const percent = (item: Warning["item"], field: AbsensiField | "infaqPct") => {
    const c = change(current[field], last?.[field]);
    if (!c || Math.abs(c.diff) < WARNING_LIMITS.percentPoints) return;
    const verb = c.direction === "up" ? "naik" : "turun";
    found.push({
      item,
      field,
      message: `${WARNING_NAME[field]} ${verb} ${formatPercent(Math.abs(c.diff), "")} poin dari ${previous?.monthName} (${formatPercent(c.from)}).`,
    });
  };

  count("absensi", "totalJamaah", current.totalJamaah, last?.totalJamaah);
  for (const field of ABSENSI_FIELDS) percent("absensi", field);

  const a = absensi(current);
  if (a && a.total > 0 && Math.abs(a.recordedPct - 100) > WARNING_LIMITS.absensiSum) {
    const gap = Math.abs(a.recordedPct - 100);
    found.push({
      item: "absensi",
      field: "absensiSum",
      message:
        a.recordedPct < 100
          ? `Jumlahnya baru ${formatPercent(a.recordedPct)}, kurang ${formatPercent(gap)}.`
          : `Jumlahnya ${formatPercent(a.recordedPct)}, lebih ${formatPercent(gap)}.`,
    });
  }

  count("infaq", "wajibInfaq", current.wajibInfaq, last?.wajibInfaq);
  percent("infaq", "infaqPct");
  count("sensus", "sensusTotal", sensusTotal(current), last ? sensusTotal(last) : null);
  return found;
}
