import { ABSENSI_FIELDS, SENSUS_FIELDS, type AbsensiField, type ReportFigures, type SensusField } from "./types";

type AbsensiInput = Pick<ReportFigures, "totalJamaah" | AbsensiField>;
type InfaqInput = Pick<ReportFigures, "wajibInfaq" | "infaqPct">;
type SensusInput = Pick<ReportFigures, SensusField>;

const round1 = (n: number) => Math.round((n + Number.EPSILON) * 10) / 10;

/** People for a percentage of `total`, rounded to the nearest person. */
export function headcount(total: number, percent: number) {
  // Percentages have one decimal, so count in tenths to keep .5 exact.
  return Math.round((total * Math.round(percent * 10)) / 1000);
}

/** Percentage with one decimal, or null when there is nobody to divide by. */
export function percentOf(part: number, total: number) {
  return total > 0 ? round1((part / total) * 100) : null;
}

/** The absensi percentages added up, as far as they are filled in. */
export const absensiSum = (r: Pick<ReportFigures, AbsensiField>) => round1(ABSENSI_FIELDS.reduce((n, f) => n + (r[f] ?? 0), 0));

export interface Absensi {
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  tanpaKeterangan: number;
  /** The four percentages added up. */
  recordedPct: number;
  /** People in none of the four groups. Negative when the percentages pass 100. */
  unrecorded: number;
}

/** Headcounts for absensi, or null until all five fields are filled in. */
export function absensi(r: AbsensiInput): Absensi | null {
  const { totalJamaah: total, hadirPct, terlambatPct, izinPct, tanpaKeteranganPct } = r;
  if (total === null || hadirPct === null || terlambatPct === null || izinPct === null || tanpaKeteranganPct === null) {
    return null;
  }
  const hadir = headcount(total, hadirPct);
  const terlambat = headcount(total, terlambatPct);
  const izin = headcount(total, izinPct);
  const tanpaKeterangan = headcount(total, tanpaKeteranganPct);
  const recordedPct = absensiSum(r);
  // At 100% any difference is only rounding, not people.
  const unrecorded = recordedPct === 100 ? 0 : total - hadir - terlambat - izin - tanpaKeterangan;
  return { total, hadir, terlambat, izin, tanpaKeterangan, recordedPct, unrecorded };
}

export interface Infaq {
  wajib: number;
  infaq: number;
  infaqPct: number;
  tidakInfaq: number;
  tidakInfaqPct: number;
}

/** Headcounts for infaq and tidak infaq, which always add up to `wajib`. Null until both fields are filled in. */
export function infaq(r: InfaqInput): Infaq | null {
  if (r.wajibInfaq === null || r.infaqPct === null) return null;
  const paid = headcount(r.wajibInfaq, r.infaqPct);
  return {
    wajib: r.wajibInfaq,
    infaq: paid,
    infaqPct: r.infaqPct,
    tidakInfaq: r.wajibInfaq - paid,
    tidakInfaqPct: round1(100 - r.infaqPct),
  };
}

/** Everyone counted in sensus, or null until all four fields are filled in. */
export function sensusTotal(r: SensusInput): number | null {
  let total = 0;
  for (const field of SENSUS_FIELDS) {
    const value = r[field];
    if (value === null) return null;
    total += value;
  }
  return total;
}

/** Typed percentages of several groups as one, by how many people each is about. Counted in tenths, like `headcount`. */
function weighed(groups: { people: number; percent: number }[]) {
  const people = groups.reduce((n, g) => n + g.people, 0);
  return percentOf(groups.reduce((n, g) => n + g.people * Math.round(g.percent * 10), 0), people * 1000);
}

export interface DesaTotals {
  /** `counted` is how many reports the total covers. Null when none has the item. */
  absensi: (Absensi & Record<AbsensiField, number | null> & { counted: number }) | null;
  infaq: { wajib: number; infaq: number; tidakInfaq: number; infaqPct: number | null; tidakInfaqPct: number | null; counted: number } | null;
  sensus: (Record<SensusField, number> & { total: number; counted: number }) | null;
}

/**
 * Totals of several reports: headcounts add up, and percentages are the typed ones weighed by the people they are about, so
 * a bigger kelompok counts for more. They never come from the headcounts, which are rounded: the total of one report is
 * exactly what was typed. Pass only reports that may be counted (approved ones). A report without an item is left out of that item.
 */
export function desaTotals(reports: ReportFigures[]): DesaTotals {
  const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((n, row) => n + pick(row), 0);

  const a = reports.flatMap((r) => {
    const own = absensi(r);
    return own ? [{ ...own, typed: r }] : [];
  });
  const i = reports.map(infaq).filter((x) => x !== null);
  const s = reports.filter((r) => sensusTotal(r) !== null);

  const total = sum(a, (x) => x.total);
  const hadir = sum(a, (x) => x.hadir);
  const terlambat = sum(a, (x) => x.terlambat);
  const izin = sum(a, (x) => x.izin);
  const tanpaKeterangan = sum(a, (x) => x.tanpaKeterangan);
  const wajib = sum(i, (x) => x.wajib);
  const paid = sum(i, (x) => x.infaq);
  const absensiPct = (pick: (x: (typeof a)[number]) => number | null) => weighed(a.map((x) => ({ people: x.total, percent: pick(x) ?? 0 })));
  const infaqPct = weighed(i.map((x) => ({ people: x.wajib, percent: x.infaqPct })));

  return {
    absensi: a.length
      ? {
          total,
          hadir,
          terlambat,
          izin,
          tanpaKeterangan,
          unrecorded: sum(a, (x) => x.unrecorded),
          recordedPct: absensiPct((x) => x.recordedPct) ?? 100,
          hadirPct: absensiPct((x) => x.typed.hadirPct),
          terlambatPct: absensiPct((x) => x.typed.terlambatPct),
          izinPct: absensiPct((x) => x.typed.izinPct),
          tanpaKeteranganPct: absensiPct((x) => x.typed.tanpaKeteranganPct),
          counted: a.length,
        }
      : null,
    infaq: i.length
      ? {
          wajib,
          infaq: paid,
          tidakInfaq: wajib - paid,
          infaqPct,
          tidakInfaqPct: infaqPct === null ? null : round1(100 - infaqPct),
          counted: i.length,
        }
      : null,
    sensus: s.length
      ? {
          dewasaLaki: sum(s, (r) => r.dewasaLaki ?? 0),
          dewasaWanita: sum(s, (r) => r.dewasaWanita ?? 0),
          generus: sum(s, (r) => r.generus ?? 0),
          balita: sum(s, (r) => r.balita ?? 0),
          total: sum(s, (r) => sensusTotal(r) ?? 0),
          counted: s.length,
        }
      : null,
  };
}

/** A headline figure: the percentage, and how many of `total` people that is. */
export interface Kelancaran {
  people: number;
  total: number;
  /** Null when there is nobody to divide by. */
  percent: number | null;
}

/**
 * "Kelancaran absensi/sambung" is hadir plus terlambat, "Kelancaran infaq" is infaq. Both use the percentages shown
 * elsewhere for the same reports, so they always agree with them. Null when no report has the item.
 */
export function kelancaran(t: DesaTotals): { absensi: Kelancaran | null; infaq: Kelancaran | null } {
  const { absensi: a, infaq: i } = t;
  return {
    absensi: a && {
      people: a.hadir + a.terlambat,
      total: a.total,
      percent: a.hadirPct === null || a.terlambatPct === null ? null : round1(a.hadirPct + a.terlambatPct),
    },
    infaq: i && { people: i.infaq, total: i.wajib, percent: i.infaqPct },
  };
}

export interface Change {
  from: number;
  to: number;
  diff: number;
  /** Change relative to `from`, in percent. Null when `from` is 0. */
  percent: number | null;
  direction: "up" | "down" | "same";
}

/** Change against last month or last year. Null when either side has no figure. */
export function change(current: number | null, previous: number | null | undefined): Change | null {
  if (current === null || previous === null || previous === undefined) return null;
  const diff = round1(current - previous);
  return {
    from: previous,
    to: current,
    diff,
    percent: previous === 0 ? null : round1((diff / previous) * 100),
    direction: diff > 0 ? "up" : diff < 0 ? "down" : "same",
  };
}

