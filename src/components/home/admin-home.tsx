import styles from "@/components/admin/admin.module.css";
import { ReportRows } from "@/components/admin/report-rows";
import { AppShell } from "@/components/ui/app-shell";
import { Row, Rows } from "@/components/ui/rows";
import { countAccounts, getAccount } from "@/lib/data/account";
import { listAttention, type Attention } from "@/lib/data/admin-home";
import { listKelompok } from "@/lib/data/kelompok";
import { currentPeriod } from "@/lib/data/periods";
import { listReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { deadlineText, formatDateTime } from "@/lib/time";

function AttentionRow({ item }: { item: Attention }) {
  switch (item.kind) {
    case "late":
      return (
        <Row
          href={routes.admin.month(item.period.key)}
          icon="calendar-clock"
          tone="danger"
          name={`${item.reports.length} laporan ${item.period.label} terlambat`}
          detail={item.reports.map((r) => r.kelompok.name).join(", ")}
        />
      );
    case "reopened":
      return (
        <Row
          href={routes.admin.report(item.report.kelompok.slug, item.report.period.key)}
          icon="lock-open"
          tone="warn"
          name={`${item.report.kelompok.name} ${item.report.period.label} masih dibuka`}
          detail="Anda membukanya lagi, dan laporannya belum dikirim ulang."
        />
      );
    case "waiting":
      return (
        <Row
          href={routes.admin.report(item.report.kelompok.slug, item.report.period.key)}
          icon="clock"
          tone="warn"
          name={`KI ${item.report.kelompok.name} belum memeriksa`}
          detail={
            item.report.submittedAt &&
            `Laporan ${item.report.period.label} menunggu sejak ${formatDateTime(item.report.submittedAt, item.report.kelompok.timezone)}`
          }
        />
      );
    case "no_kelompok":
      return <Row href={routes.admin.newKelompok} icon="plus" tone="warn" name="Tambah kelompok pertama" detail="Setelah itu buatkan akunnya." />;
    case "no_account":
      return (
        <Row
          href={`${routes.admin.newAccount}?kelompok=${item.kelompok.slug}&peran=${item.role}`}
          icon="user-plus"
          tone="warn"
          name={`${item.kelompok.name} belum punya ${item.role === "ki" ? "KI" : "penerobos"}`}
          detail="Buatkan akunnya"
        />
      );
    case "no_phone":
      return (
        <Row
          href={routes.admin.accounts}
          icon="users-round"
          tone="warn"
          name={`${item.count} akun belum punya nomor HP`}
          detail="Penerobos dan KI tanpa nomor HP tidak mendapat pesan WhatsApp."
        />
      );
  }
}

/** Where this month stands, what needs admin, and the way to everything admin sets up. */
export async function AdminHome({ viewer }: { viewer: Viewer }) {
  const db = getDb();
  const now = new Date();
  const period = await currentPeriod(db, now);
  const reports = period ? await listReports(db, viewer, period, now) : [];
  const attention = await listAttention(db, viewer, now);
  const accounts = await countAccounts(db, viewer);
  const kelompok = (await listKelompok(db, viewer)).length;
  const settings = await getSettings(db);
  const arrived = reports.filter((r) => r.status === "approved").length;
  const title = !kelompok
    ? "Mulai dengan menambah kelompok"
    : !period
      ? "Belum ada bulan yang dibuka"
      : arrived === reports.length
        ? "Semua laporan sudah masuk"
        : `${arrived} dari ${reports.length} laporan sudah masuk`;
  return (
    <AppShell
      left="Admin"
      right={period?.label}
      account={await getAccount(db, viewer)}
      title={title}
      lead={period && deadlineText(period.deadlineAt, now)}
      leadIcon="calendar-clock"
      wide
    >
      <div className={styles.columns}>
        <div className={styles.groups}>
          {attention.length > 0 && (
            <section>
              <h2 className={styles.heading}>Perlu perhatian</h2>
              <Rows>
                {attention.map((item, i) => (
                  <AttentionRow key={i} item={item} />
                ))}
              </Rows>
            </section>
          )}
          {period && reports.length > 0 && (
            <section>
              <h2 className={styles.heading}>Laporan {period.label}</h2>
              <ReportRows reports={reports} />
            </section>
          )}
          {period && (
            <Rows>
              <Row href={routes.desaStatus(period.key)} icon="chart-column" name="Papan desa" detail="Status, angka, dan laporan desa dalam PDF" />
            </Rows>
          )}
        </div>
        <section>
          <h2 className={styles.heading}>Atur</h2>
          <Rows>
            <Row href={routes.admin.accounts} icon="users-round" name="Akun" detail={`${accounts} akun aktif`} />
            <Row href={routes.admin.kelompok} icon="map-pin" name="Kelompok" detail={`${kelompok} kelompok`} />
            <Row href={routes.admin.months} icon="calendar-clock" name="Bulan" detail="Batas kirim, tutup, dan buka lagi" />
            <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Baca dan unggah PDF" />
            <Row href={routes.admin.history} icon="history" name="Riwayat" detail="Siapa melakukan apa" />
            <Row
              href={routes.admin.settings}
              icon="settings"
              name="Pengaturan"
              detail={`${settings.defaultPasswordPattern ? "Pola kata sandi terisi" : "Pola kata sandi belum diisi"}, WhatsApp ${settings.whatsappSending ? "menyala" : "mati"}`}
            />
          </Rows>
        </section>
      </div>
    </AppShell>
  );
}
