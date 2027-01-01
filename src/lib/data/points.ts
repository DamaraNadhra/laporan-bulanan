import { asc, eq } from "drizzle-orm";
import { kelompok, reportBullets, reports } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { canSeeFigures, canViewDesa, kelompokScope, type Viewer } from "@/lib/permissions";
import type { ItemKey } from "@/lib/report/types";
import { additionsOf } from "./desa-additions";

/** A point of a report, with the report it stands in. */
export interface Point {
  key: string;
  reportId: number;
  section: ItemKey;
  text: string;
  /** The desa added it after the approval. */
  added: boolean;
}

/**
 * The points of every report whose figures this person may see, so for a desa only of approved ones. What a desa added is there
 * for that desa and admin, never for a kelompok. Only the search reads points of many months at once.
 */
export async function listPoints(db: Db, viewer: Viewer): Promise<Point[]> {
  const rows = await db
    .select({ id: reportBullets.id, reportId: reports.id, section: reportBullets.section, text: reportBullets.body, kelompokId: kelompok.id, desaId: kelompok.desaId, status: reports.status })
    .from(reportBullets)
    .innerJoin(reports, eq(reports.id, reportBullets.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .where(kelompokScope(viewer, reports.kelompokId))
    .orderBy(asc(reportBullets.id));
  const written = rows
    .filter((row) => canSeeFigures(viewer, row))
    .map(({ id, reportId, section, text }): Point => ({ key: `${id}`, reportId, section, text, added: false }));
  if (!canViewDesa(viewer)) return written;
  const approved = await db.select({ id: reports.id }).from(reports).where(eq(reports.status, "approved"));
  const additions = await additionsOf(db, viewer, approved.map((r) => r.id));
  return [...written, ...[...additions].flatMap(([reportId, list]) => list.map(({ id, section, text }): Point => ({ key: `added-${id}`, reportId, section, text, added: true })))];
}
