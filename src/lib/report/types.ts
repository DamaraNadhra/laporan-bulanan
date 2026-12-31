import type { BulletSection } from "@/lib/db/schema";

export const ABSENSI_FIELDS = ["hadirPct", "terlambatPct", "izinPct", "tanpaKeteranganPct"] as const;
export const SENSUS_FIELDS = ["dewasaLaki", "dewasaWanita", "generus", "balita"] as const;
export const BULLET_SECTIONS = ["pembangunan", "kendala", "usulan"] as const satisfies readonly BulletSection[];
/** The six items that make a report complete. */
export const ITEMS = ["absensi", "infaq", "sensus", ...BULLET_SECTIONS] as const;
/** "Laporan lainnya": answers to questions from daerah or pusat. Optional, so it is not in `ITEMS` and never counts as missing. */
export const EXTRA_ITEM = "lainnya" satisfies BulletSection;
export const ALL_ITEMS = [...ITEMS, EXTRA_ITEM] as const;

/** What a desa can add to an approved report, in the order of its own pages. */
export const ADDITION_SECTIONS = ["kendala", "usulan", EXTRA_ITEM] as const satisfies readonly BulletSection[];

export type AdditionSection = (typeof ADDITION_SECTIONS)[number];
export type AbsensiField = (typeof ABSENSI_FIELDS)[number];
export type SensusField = (typeof SENSUS_FIELDS)[number];
export type ItemKey = (typeof ALL_ITEMS)[number];

export const MAX_BULLETS = 5;
export const MAX_BULLET_LENGTH = 200;

/** `none` is the "Belum ada" choice. */
export interface BulletItem {
  none: boolean;
  points: string[];
}

/** Everything people type into a report. Null means not filled in yet. */
export interface ReportFigures {
  totalJamaah: number | null;
  hadirPct: number | null;
  terlambatPct: number | null;
  izinPct: number | null;
  tanpaKeteranganPct: number | null;
  absensiRemarks: string | null;
  wajibInfaq: number | null;
  infaqPct: number | null;
  infaqRemarks: string | null;
  dewasaLaki: number | null;
  dewasaWanita: number | null;
  generus: number | null;
  balita: number | null;
  sensusRemarks: string | null;
  pembangunan: BulletItem;
  kendala: BulletItem;
  usulan: BulletItem;
  /** Never `none`: left empty when there is nothing to answer. */
  lainnya: BulletItem;
}

export function emptyFigures(): ReportFigures {
  return {
    totalJamaah: null,
    hadirPct: null,
    terlambatPct: null,
    izinPct: null,
    tanpaKeteranganPct: null,
    absensiRemarks: null,
    wajibInfaq: null,
    infaqPct: null,
    infaqRemarks: null,
    dewasaLaki: null,
    dewasaWanita: null,
    generus: null,
    balita: null,
    sensusRemarks: null,
    pembangunan: { none: false, points: [] },
    kendala: { none: false, points: [] },
    usulan: { none: false, points: [] },
    lainnya: { none: false, points: [] },
  };
}
