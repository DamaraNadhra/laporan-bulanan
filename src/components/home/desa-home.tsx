import clsx from "clsx";
import Link from "next/link";
import { AppShell } from "@/components/ui/app-shell";
import { SummaryLine } from "@/components/ui/item-card";
import { countAccounts, getAccount } from "@/lib/data/account";
import { currentPeriod } from "@/lib/data/periods";
import { listReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { STATE_LABEL } from "@/lib/labels";
import { canManageAccounts, type Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { deadlineText } from "@/lib/time";
import styles from "./home.module.css";

/** Desa and admin: who has sent the report. The full status board and the figures get their own pages. */
export async function DesaHome({ viewer }: { viewer: Viewer }) {
  const db = getDb();
  const now = new Date();
  const account = await getAccount(db, viewer);
  const period = await currentPeriod(db, now);
  const left = viewer.level === "admin" ? "Admin" : "Desa";
  if (!period) {
    return (
      <AppShell left={left} account={account} title="Belum ada bulan yang dibuka">
        <p>Laporan akan muncul di sini saat bulan pertama dibuka.</p>
      </AppShell>
    );
  }

  const reports = await listReports(db, viewer, period, now);
  const arrived = reports.filter((r) => r.status === "approved").length;
  return (
    <AppShell
      left={left}
      right={period.label}
      account={account}
      title={`${arrived} dari ${reports.length} laporan sudah masuk`}
      lead={deadlineText(period.deadlineAt, now)}
      leadIcon="calendar-clock"
    >
      <div className={styles.groups}>
        <section>
          <h2 className={styles.heading}>Kelompok</h2>
          <ul className={styles.rows}>
            {reports.map((r) => (
              <li key={r.kelompok.id}>
                <Link className={styles.row} href={routes.report(r.kelompok.slug, period.key)}>
                  <span className={styles.rowText}>
                    <strong className={styles.rowName}>{r.kelompok.name}</strong>
                    <span className={clsx(styles.rowState, !r.progress.complete && styles.todo)}>
                      {r.late && "Terlambat. "}
                      {STATE_LABEL[r.state]}
                    </span>
                  </span>
                  <strong className={styles.rowCount}>
                    {r.progress.done}/{r.progress.total}
                  </strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>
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
