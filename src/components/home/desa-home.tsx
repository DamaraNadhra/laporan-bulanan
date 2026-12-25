import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { StatusBoard } from "@/components/desa/status-board";
import { AppShell } from "@/components/ui/app-shell";
import { SummaryLine } from "@/components/ui/item-card";
import { countAccounts, getAccount } from "@/lib/data/account";
import { currentPeriod, getPeriod } from "@/lib/data/periods";
import { listReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { canManageAccounts, type Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { deadlineText, type Month } from "@/lib/time";
import styles from "./home.module.css";

function heading(arrived: number, total: number) {
  if (total > 0 && arrived === total) return "Semua laporan sudah masuk";
  return `${arrived} dari ${total} laporan sudah masuk`;
}

/** Desa and admin: the status board of one month, by default the one whose deadline is next. */
export async function DesaHome({ viewer, month }: { viewer: Viewer; month?: Month }) {
  const db = getDb();
  const now = new Date();
  const account = await getAccount(db, viewer);
  const shown = month ?? (await currentPeriod(db, now));
  const left = viewer.level === "admin" ? "Admin" : "Desa";
  if (!shown) {
    return (
      <AppShell left={left} account={account} title="Belum ada bulan yang dibuka">
        <p>Laporan akan muncul di sini saat bulan pertama dibuka.</p>
      </AppShell>
    );
  }

  const period = await getPeriod(db, shown, now);
  const reports = await listReports(db, viewer, period, now);
  return (
    <AppShell
      wide
      left={left}
      right={await desaMonthPicker(period, routes.desaStatus, now)}
      account={account}
      title={heading(reports.filter((r) => r.status === "approved").length, reports.length)}
      lead={deadlineText(period.deadlineAt, now)}
      leadIcon="calendar-clock"
      aside={<DesaTabs current="status" month={period.key} />}
    >
      <div className={styles.groups}>
        <StatusBoard reports={reports} now={now} />
        {canManageAccounts(viewer) && (
          <section>
            <h2 className={styles.heading}>Akun</h2>
            <SummaryLine icon="users-round" name="Akun aktif" value={await countAccounts(db, viewer)} />
          </section>
        )}
      </div>
    </AppShell>
  );
}
