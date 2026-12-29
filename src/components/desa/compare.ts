import type { DesaMonth } from "@/lib/data/desa";
import type { Translate } from "@/lib/language";
import { rowSource, totalSource, type CellSource } from "@/lib/report/desa-cells";
import { FIGURES, type FigureLine } from "./board-lines";

interface Compared {
  name: string;
  value: string;
  /** `40 orang`, and the same figure in earlier months. */
  notes: string[];
  /** How far the bar goes, from 0 to 100. */
  bar: number;
}

/** One figure of every kelompok with an approved report, from the highest to the lowest. */
export interface ComparedFigure {
  label: string;
  desa: Omit<Compared, "bar" | "name">;
  /** Where the desa stands on the bars. Null for a number of people, which adds up. */
  mark: number | null;
  rows: Compared[];
}

/** Every figure of the desa board, across the kelompok whose report is approved. */
export function compareFigures(data: DesaMonth, t: Translate): ComparedFigure[] {
  const desa = totalSource(data, t);
  const sources = data.rows.flatMap((row) => (row.figures ? [{ name: row.report.kelompok.name, source: rowSource(data, row, row.figures, t) }] : []));
  const shown = (line: FigureLine, source: CellSource) => {
    const { value, note, before = [] } = line.cell(source, t);
    return { value, notes: [...(note && line.kind === "percent" ? [note] : []), ...before] };
  };
  return FIGURES.map((line): ComparedFigure => {
    const values = sources.map(({ name, source }) => ({ name, source, n: line.pick(source.now) ?? 0 })).toSorted((a, b) => b.n - a.n);
    const top = line.kind === "percent" ? 100 : Math.max(1, ...values.map((v) => v.n));
    return {
      label: t(line.label),
      desa: shown(line, desa),
      mark: line.kind === "percent" ? (line.pick(desa.now) ?? null) : null,
      rows: values.map(({ name, source, n }) => ({ name, ...shown(line, source), bar: (n / top) * 100 })),
    };
  });
}
