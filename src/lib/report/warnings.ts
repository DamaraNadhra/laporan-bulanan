import { absensi, change, sensusTotal } from "./calc";
import { ABSENSI_FIELDS, type AbsensiField, type ReportFigures } from "./types";
import { changeText } from "./compare";
import { both, indonesian, type Text, type Translate } from "@/lib/language";
import { FIGURE_LABEL } from "@/lib/labels";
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
export const WARNING_NAME: Record<Exclude<WarningField, "absensiSum">, Text> = {
  totalJamaah: FIGURE_LABEL.totalJamaah,
  hadirPct: FIGURE_LABEL.hadirPct,
  terlambatPct: FIGURE_LABEL.terlambatPct,
  izinPct: FIGURE_LABEL.izinPct,
  tanpaKeteranganPct: FIGURE_LABEL.tanpaKeteranganPct,
  wajibInfaq: both("Wajib infaq", "Members who must give infaq"),
  infaqPct: FIGURE_LABEL.infaqPct,
  sensusTotal: both("Total sensus", "Census total"),
};

/**
 * Everything worth a second look, in form order. Works on a half-filled report.
 * `previous` is last month's approved report and its month name, or null when there is none.
 */
export function warnings(
  current: ReportFigures,
  previous: { figures: ReportFigures; monthName: string } | null,
  t: Translate = indonesian,
): Warning[] {
  const found: Warning[] = [];
  const last = previous?.figures;

  const count = (item: Warning["item"], field: "totalJamaah" | "wajibInfaq" | "sensusTotal", now: number | null, before?: number | null) => {
    const c = change(now, before);
    if (!c || Math.abs(c.diff) < WARNING_LIMITS.countPeople) return;
    if (c.percent !== null && Math.abs(c.percent) < WARNING_LIMITS.countPercent) return;
    const [name, size, from, month] = [t(WARNING_NAME[field]), formatNumber(Math.abs(c.diff), t), formatNumber(c.from, t), previous?.monthName];
    const moved = changeText("sensus", now, before, t);
    const message =
      field === "sensusTotal"
        ? t(`${name} ${moved} dari ${from} jiwa di ${month}.`, `${name} ${moved} from ${from} people in ${month}.`)
        : t(`${name} ${c.direction === "up" ? "naik" : "turun"} ${size} orang dari ${month} (${from}).`, `${name}: ${c.direction === "up" ? "up" : "down"} ${size} people from ${month} (${from}).`);
    found.push({ item, field, message });
  };
  const percent = (item: Warning["item"], field: AbsensiField | "infaqPct") => {
    const c = change(current[field], last?.[field]);
    if (!c || Math.abs(c.diff) < WARNING_LIMITS.percentPoints) return;
    const [name, size, from, month] = [t(WARNING_NAME[field]), formatPercent(Math.abs(c.diff), t, ""), formatPercent(c.from, t), previous?.monthName];
    found.push({
      item,
      field,
      message: t(
        `${name} ${c.direction === "up" ? "naik" : "turun"} ${size} poin dari ${month} (${from}).`,
        `${name}: ${c.direction === "up" ? "up" : "down"} ${size} points from ${month} (${from}).`,
      ),
    });
  };

  count("absensi", "totalJamaah", current.totalJamaah, last?.totalJamaah);
  for (const field of ABSENSI_FIELDS) percent("absensi", field);

  const a = absensi(current);
  if (a && a.total > 0 && Math.abs(a.recordedPct - 100) > WARNING_LIMITS.absensiSum) {
    const gap = formatPercent(Math.abs(a.recordedPct - 100), t);
    const sum = formatPercent(a.recordedPct, t);
    found.push({
      item: "absensi",
      field: "absensiSum",
      message:
        a.recordedPct < 100
          ? t(`Jumlahnya baru ${sum}, kurang ${gap}.`, `They add up to only ${sum}, ${gap} short.`)
          : t(`Jumlahnya ${sum}, lebih ${gap}.`, `They add up to ${sum}, ${gap} too much.`),
    });
  }

  count("infaq", "wajibInfaq", current.wajibInfaq, last?.wajibInfaq);
  percent("infaq", "infaqPct");
  count("sensus", "sensusTotal", sensusTotal(current), last ? sensusTotal(last) : null);
  return found;
}
