import { change, sensusTotal, type Absensi, type Change } from "./calc";
import { formatNumber, formatPercent } from "./format";
import type { DesaMonth } from "@/lib/data/desa";
import { isItemDone } from "./progress";
import type { ReportFigures } from "./types";

/** An earlier month's approved figures. `label` is `Februari`, or `Maret 2026` for last year. */
export interface Comparison {
  label: string;
  figures: ReportFigures;
}

const moved = (c: Change | null, up: string, down: string, same: string) =>
  c ? { up, down, same }[c.direction] : "";

/** `Februari: 135 jiwa, naik 1` */
export function countChange(current: number | null, before: number | null, label: string, unit: string) {
  const c = change(current, before);
  if (!c) return null;
  const size = formatNumber(Math.abs(c.diff));
  return `${label}: ${formatNumber(c.from)} ${unit}, ${moved(c, `naik ${size}`, `turun ${size}`, "tetap")}`;
}

/** `Belum tercatat 14,4%, 18 orang.` Null when the four percentages make 100%. */
export function unrecordedText(a: Absensi): string | null {
  const gap = change(a.recordedPct, 100);
  if (!gap || gap.direction === "same") return null;
  const size = `${formatPercent(Math.abs(gap.diff))}, ${formatNumber(Math.abs(a.unrecorded))} orang`;
  return gap.direction === "down" ? `Belum tercatat ${size}.` : `Tercatat lebih ${size}.`;
}

/** The sentence under the kelompok's name: `Hadir 48%, turun dari 76% bulan lalu. Infaq 88%, naik dari 84%.` */
export function sheetSummary(now: ReportFigures, lastMonth: Comparison | null): string {
  const before = lastMonth?.figures ?? null;
  const percent = (name: string, value: number, old: number | null | undefined, when = "") => {
    const c = change(value, old);
    const from = c && formatPercent(c.from);
    return `${name} ${formatPercent(value)}${moved(c, `, naik dari ${from}${when}`, `, turun dari ${from}${when}`, `, sama seperti bulan lalu`)}.`;
  };
  const parts: string[] = [];
  if (isItemDone(now, "absensi")) parts.push(percent("Hadir", now.hadirPct ?? 0, before?.hadirPct, " bulan lalu"));
  if (isItemDone(now, "infaq")) parts.push(percent("Infaq", now.infaqPct ?? 0, before?.infaqPct));
  const people = sensusTotal(now);
  if (people !== null) {
    const c = change(people, before && sensusTotal(before));
    const size = formatNumber(Math.abs(c?.diff ?? 0));
    parts.push(`Sensus ${formatNumber(people)} jiwa${moved(c, `, bertambah ${size}`, `, berkurang ${size}`, ", tetap")}.`);
  }
  return parts.join(" ") || "Angka laporan ini belum diisi.";
}

/** The sentence at the top of a page of the desa report: `Hadir 65%, 180 dari 276 jamaah. Februari 78%.` */
export function desaSummary(data: Pick<DesaMonth, "totals" | "lastMonth" | "lastYear">, item: "absensi" | "infaq" | "sensus"): string {
  const before = [data.lastMonth, data.lastYear].filter((e) => e !== null);
  const pct = (n: number | null | undefined) => (n === null || n === undefined ? null : formatPercent(n));
  const parts: (string | null)[] = [];
  const { absensi: a, infaq: i, sensus: s } = data.totals;
  if (item === "absensi" && a) {
    parts.push(`Hadir ${pct(a.hadirPct) ?? "0%"}, ${formatNumber(a.hadir)} dari ${formatNumber(a.total)} jamaah.`);
    for (const e of before) if (e.totals) parts.push(`${e.label} ${pct(e.totals.absensi?.hadirPct)}.`);
  } else if (item === "infaq" && i) {
    parts.push(`Infaq ${pct(i.infaqPct) ?? "0%"}, ${formatNumber(i.infaq)} dari ${formatNumber(i.wajib)} orang yang wajib infaq.`);
    for (const e of before) if (e.totals) parts.push(`${e.label} ${pct(e.totals.infaq?.infaqPct)}.`);
  } else if (item === "sensus" && s) {
    parts.push(`Total ${formatNumber(s.total)} jiwa.`);
    for (const e of before) {
      const text = countChange(s.total, e.totals?.sensus?.total ?? null, e.label, "jiwa");
      if (text) parts.push(`${text}.`);
    }
  }
  return parts.join(" ");
}
