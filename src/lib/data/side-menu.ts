import { count, eq, and } from "drizzle-orm";
import { kelompok, periods, reports } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { ROLE_LABEL } from "@/lib/labels";
import { both, type Text } from "@/lib/language";
import { decides, decidesNow, kelompokScope, type Viewer } from "@/lib/permissions";
import { reportToShow } from "@/lib/report/overview";
import type { ReportState } from "@/lib/report/state";
import { monthKey } from "@/lib/time";
import { countAccounts } from "./account";
import { getDesa } from "./desa";
import { listDesa } from "./desa-list";
import { getKelompok, listKelompok } from "./kelompok";
import { currentPeriod, listPeriods } from "./periods";
import { listKelompokReports } from "./reports";

export interface MenuMonth {
  /** `2026-12` */
  key: string;
  /** Of a kelompok's own report. */
  state?: ReportState;
  passedTo?: number | null;
  /** How many reports of the desa are approved. */
  arrived?: number;
}

/** What the menu of a desktop needs to know. The links themselves are in components/menu. */
export type SideMenuData = { place: string; role: Text | null } & (
  | { kind: "kelompok"; slug: string; /** Approves reports: the KI or Wakil KI. */ isKi: boolean; waiting: number; current: string | null; months: MenuMonth[] }
  | { kind: "desa"; current: string | null; firstKelompok: string | null; total: number; months: MenuMonth[] }
  | { kind: "admin"; current: string | null; firstKelompok: string | null; accounts: number; kelompok: number; desas: { slug: string; name: string }[] }
);

/** Approved reports by month, of the kelompok this person may see. */
async function countApproved(db: Db, viewer: Viewer, desaId: number) {
  const rows = await db
    .select({ year: periods.year, month: periods.month, n: count() })
    .from(reports)
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .where(and(kelompokScope(viewer, reports.kelompokId), eq(kelompok.desaId, desaId), eq(reports.status, "approved")))
    .groupBy(periods.year, periods.month);
  return new Map(rows.map((r) => [monthKey(r), r.n]));
}

export async function getSideMenu(db: Db, viewer: Viewer, now = new Date()): Promise<SideMenuData> {
  const role = viewer.role && ROLE_LABEL[viewer.role];
  if (viewer.level === "kelompok" && viewer.kelompokId !== null) {
    const { name, slug } = await getKelompok(db, viewer, { id: viewer.kelompokId });
    const all = await listKelompokReports(db, viewer, viewer.kelompokId, now);
    const isKi = decides(viewer);
    const waiting = all.filter((r) => r.state === "submitted" && decidesNow(viewer, r));
    return {
      kind: "kelompok",
      place: name,
      role,
      slug,
      isKi,
      waiting: isKi ? waiting.length : 0,
      current: ((isKi && waiting[0]) || reportToShow(all, now))?.period.key ?? null,
      months: all.map((r) => ({ key: r.period.key, state: r.state, passedTo: r.passedTo })),
    };
  }
  const current = (await currentPeriod(db, now))?.key ?? null;
  if (viewer.level === "desa") {
    const desa = await getDesa(db, viewer);
    const approved = await countApproved(db, viewer, desa.id);
    return {
      kind: "desa",
      place: desa.name,
      role,
      current,
      firstKelompok: desa.kelompok[0]?.name ?? null,
      total: desa.kelompok.length,
      months: (await listPeriods(db, now)).map(({ key }) => ({ key, arrived: approved.get(key) ?? 0 })),
    };
  }
  const desas = await listDesa(db, viewer);
  const all = await listKelompok(db, viewer);
  return {
    kind: "admin",
    place: "Admin",
    role: desas.length === 1 && desas[0] ? both(desas[0].name, desas[0].name) : null,
    current,
    accounts: await countAccounts(db, viewer),
    firstKelompok: all[0]?.name ?? null,
    kelompok: all.length,
    desas: desas.map(({ slug, name }) => ({ slug, name })),
  };
}
