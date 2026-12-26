import type { BulletItem, ItemKey, ReportFigures } from "./types";

export type Field = keyof ReportFigures;
export type FieldValue = ReportFigures[Field];
export type Edit = { [F in Field]?: ReportFigures[F] };
/** For each changed field, every value this person has seen or sent. An edit counts only if one of them is still stored. */
export type Bases = { [F in Field]?: readonly unknown[] };

const isBullets = (v: unknown): v is BulletItem => typeof v === "object" && v !== null && "points" in v;

/** The value as it is stored: no space around text, no empty text or bullets. */
export function tidy<V extends FieldValue>(value: V): V {
  if (typeof value === "string") return (value.trim() || null) as V;
  if (isBullets(value)) return { none: value.none, points: value.points.map((p) => p.trim()).filter(Boolean) } as V;
  return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (isBullets(a) && isBullets(b)) {
    return a.none === b.none && a.points.length === b.points.length && a.points.every((p, i) => p === b.points[i]);
  }
  return a === b;
}

/**
 * Splits an edit into what may be written and what someone else changed first. A field is written when the stored
 * value is one the editor knew about. Sending the same edit twice is harmless.
 */
export function mergeEdit(stored: ReportFigures, edit: Edit, bases: Bases): { write: Edit; conflicts: Field[] } {
  const write: Edit = {};
  const conflicts: Field[] = [];
  for (const field of Object.keys(edit) as Field[]) {
    if (sameValue(stored[field], edit[field])) continue;
    if (bases[field]?.some((base) => sameValue(stored[field], base))) Object.assign(write, { [field]: edit[field] });
    else conflicts.push(field);
  }
  return { write, conflicts };
}

/** The item each field belongs to. */
export const FIELD_ITEM: Record<Field, ItemKey> = {
  totalJamaah: "absensi",
  hadirPct: "absensi",
  terlambatPct: "absensi",
  izinPct: "absensi",
  tanpaKeteranganPct: "absensi",
  absensiRemarks: "absensi",
  wajibInfaq: "infaq",
  infaqPct: "infaq",
  infaqRemarks: "infaq",
  dewasaLaki: "sensus",
  dewasaWanita: "sensus",
  generus: "sensus",
  balita: "sensus",
  sensusRemarks: "sensus",
  pembangunan: "pembangunan",
  kendala: "kendala",
  usulan: "usulan",
  lainnya: "lainnya",
};
