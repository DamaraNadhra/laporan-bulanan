import type { BulletSection } from "@/lib/db/schema";
import type { ReportFigures } from "./types";

/** One report that goes into a merged list. `label` is what stands in brackets after its points: `Auckland`, or `Auckland, Februari`. */
export interface PointSource {
  label: string;
  figures: ReportFigures;
}

export interface LabelledPoint {
  text: string;
  label: string;
}

/** The points of every report in one list, in the order of the reports. Empty when all of them say "Tidak ada". */
export function mergePoints(sources: PointSource[], section: BulletSection): LabelledPoint[] {
  return sources.flatMap(({ label, figures }) => figures[section].points.map((text) => ({ text, label })));
}
