import type { Text, Translate } from "@/lib/language";
import { GRAPH_LABEL } from "@/components/graph/trend";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import type { DesaTotals } from "@/lib/report/calc";
import { peopleText } from "@/lib/report/compare";
import { addedCount, earlierLines, pointCount, type CellSource } from "@/lib/report/desa-cells";
import { formatNumber, formatPercent } from "@/lib/report/format";
import type { BulletSection } from "@/lib/db/schema";
import { BULLET_SECTIONS, EXTRA_ITEM, SENSUS_FIELDS, type ItemKey } from "@/lib/report/types";

/** One figure or count as the desa board writes it. The sheet has these beside each other, a phone below each other. */
export interface Cell {
  value: string;
  note?: string;
  /** The note goes below the value, where both do not fit beside each other in every column. */
  below?: boolean;
  /** The same figure in earlier months, or how many of the points are from the desa. */
  before?: string[];
}

export interface Line {
  label: Text;
  cell: (s: CellSource, t: Translate) => Cell;
}

export type Pick = (totals: DesaTotals) => number | null | undefined;

/** A line with a number that kelompok can be compared by. */
export interface FigureLine extends Line {
  kind: "percent" | "sensus";
  pick: Pick;
}

/** So nobody takes a point of the desa for one the KI approved. */
function ofDesa(s: CellSource, section: BulletSection, t: Translate) {
  const n = addedCount(s, section);
  return n ? [t(`termasuk ${n} tambahan desa`, `including ${n} added by the desa`)] : [];
}

const share = (label: Text, percent: Pick, people: Pick, compare = false): FigureLine => ({
  label,
  kind: "percent",
  pick: percent,
  cell: (s, t) => {
    const n = percent(s.now);
    return {
      value: n === null || n === undefined ? "–" : formatPercent(n, t),
      note: t(`${formatNumber(people(s.now) ?? 0, t)} orang`, peopleText(people(s.now) ?? 0, t)),
      below: true,
      before: compare ? earlierLines(s, "percent", percent, t) : [],
    };
  },
});

export const HADIR = share(FIGURE_LABEL.hadirPct, (d) => d.absensi?.hadirPct, (d) => d.absensi?.hadir, true);
export const INFAQ = share(ITEM_LABEL.infaq, (d) => d.infaq?.infaqPct, (d) => d.infaq?.infaq, true);
export const SENSUS: FigureLine = {
  label: ITEM_LABEL.sensus,
  kind: "sensus",
  pick: (d) => d.sensus?.total,
  cell: (s, t) => ({
    value: formatNumber(s.now.sensus?.total ?? 0, t),
    note: t("jiwa", "people"),
    before: earlierLines(s, "sensus", (d) => d.sensus?.total, t),
  }),
};
const ABSENSI: [FigureLine, ...FigureLine[]] = [
  HADIR,
  share(FIGURE_LABEL.terlambatPct, (d) => d.absensi?.terlambatPct, (d) => d.absensi?.terlambat),
  share(FIGURE_LABEL.izinPct, (d) => d.absensi?.izinPct, (d) => d.absensi?.izin),
  share(FIGURE_LABEL.tanpaKeteranganPct, (d) => d.absensi?.tanpaKeteranganPct, (d) => d.absensi?.tanpaKeterangan),
];

/** Who the people of sensus are. The sheet only has room for all of them together. */
export const SENSUS_GROUPS = SENSUS_FIELDS.map((field): FigureLine => {
  const pick: Pick = (d) => d.sensus?.[field];
  return { label: FIGURE_LABEL[field], kind: "sensus", pick, cell: (s, t) => ({ value: formatNumber(pick(s.now) ?? 0, t) }) };
});

/** Every figure that kelompok can be compared by. */
export const FIGURES = [...ABSENSI, INFAQ, { ...SENSUS, label: GRAPH_LABEL.jamaah }, ...SENSUS_GROUPS];

export interface ItemLines {
  item: ItemKey;
  lines: [Line, ...Line[]];
}

/** The rows of the sheet, by item. A report that is not approved gets one cell per item. */
export const ITEMS: ItemLines[] = [
  { item: "absensi", lines: ABSENSI },
  { item: "infaq", lines: [INFAQ] },
  { item: "sensus", lines: [SENSUS] },
  ...BULLET_SECTIONS.map((section): { item: ItemKey; lines: [Line] } => ({
    item: section,
    lines: [
      {
        label: ITEM_LABEL[section],
        cell: (s, t) => {
          const n = pointCount(s, section);
          return typeof n === "number" ? { value: formatNumber(n, t), note: t("poin", n === 1 ? "point" : "points"), before: ofDesa(s, section, t) } : { value: t(NO_POINTS) };
        },
      },
    ],
  })),
];

/** Optional: only in the sheet when a kelompok wrote something, and empty is not missing. */
export const EXTRA: ItemLines = {
  item: EXTRA_ITEM,
  lines: [
    {
      label: ITEM_LABEL[EXTRA_ITEM],
      cell: (s, t) => {
        const n = pointCount(s, EXTRA_ITEM);
        return typeof n === "number" && n > 0 ? { value: String(n), note: t("poin", n === 1 ? "point" : "points"), before: ofDesa(s, EXTRA_ITEM, t) } : { value: "–" };
      },
    },
  ],
};
