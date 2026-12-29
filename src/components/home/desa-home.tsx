import type { Translate } from "@/lib/language";
import { getT } from "@/lib/language/server";
import { DesaBoard } from "@/components/desa/desa-board";
import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { KelompokBars } from "@/components/graph/comparison";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDesa, getDesaMonth } from "@/lib/data/desa";
import { currentPeriod, firstMonthText } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { desaTotals } from "@/lib/report/calc";
import { compareKelompok } from "@/lib/report/trend";
import { routes } from "@/lib/routes";
import { deadlineText, type Month, monthLabel } from "@/lib/time";
import styles from "./home.module.css";
import { HomeLinks } from "./home-links";

function heading(arrived: number, total: number, t: Translate) {
  if (total > 0 && arrived === total) return t("Semua laporan sudah masuk", "Every report is in");
  return t(`${arrived} dari ${total} laporan sudah masuk`, `${arrived} of ${total} reports are in`);
}

/** The desa board of one month, by default the one whose deadline is next. Home for desa; admin comes here from their own home. */
export async function DesaHome({ viewer, month, desaId, chosen }: { viewer: Viewer; month?: Month; desaId?: number; chosen?: string }) {
  const t = await getT();
  const db = getDb();
  const now = new Date();
  const account = await getAccount(db, viewer);
  const shown = month ?? (await currentPeriod(db, now));
  if (!shown) {
    return (
      <AppShell left={(await getDesa(db, viewer, desaId)).name} account={account} title={t("Belum ada bulan yang dibuka", "No month is open yet")} lead={await firstMonthText(db, now, t)} leadIcon="calendar-clock">
        {viewer.level === "desa" && <HomeLinks />}
      </AppShell>
    );
  }

  const data = await getDesaMonth(db, viewer, shown, now, desaId);
  const { period } = data;
  const comparison = compareKelompok(
    data.rows.map((r) => ({ name: r.report.kelompok.name, totals: r.figures && desaTotals([r.figures]) })),
    data.totals,
  );
  return (
    <AppShell
      wide
      left={viewer.level === "admin" && !chosen ? t("Beranda", "Home") : data.name}
      back={viewer.level === "admin" ? routes.home : undefined}
      right={await desaMonthPicker(period, (m) => routes.desaStatus(m, chosen), now)}
      account={account}
      title={heading(data.approved, data.rows.length, t)}
      lead={deadlineText(period.deadlineAt, now, t)}
      leadIcon="calendar-clock"
      aside={<DesaTabs current="papan" month={period.key} desa={chosen} />}
    >
      <div data-enter="each" className={styles.groups}>
        <DesaBoard data={data} now={now} report={routes.desaReport(period.key, chosen)} />
        {comparison && (
          <section className={styles.comparison}>
            <h2 className={styles.heading}>{t("Perbandingan kelompok", "Kelompok compared")}, {monthLabel(period, t)}</h2>
            <KelompokBars comparison={comparison} t={t} />
          </section>
        )}
        {viewer.level === "desa" && <HomeLinks periods={routes.desaPeriods()} />}
      </div>
    </AppShell>
  );
}
