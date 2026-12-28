import { Fragment } from "react";
import styles from "@/components/admin/admin.module.css";
import { ReportRows } from "@/components/admin/report-rows";
import { AppShell } from "@/components/ui/app-shell";
import { Row, Rows } from "@/components/ui/rows";
import { countAccounts, getAccount } from "@/lib/data/account";
import { listAttention, type Attention } from "@/lib/data/admin-home";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { currentPeriod, firstMonthText } from "@/lib/data/periods";
import { listReports } from "@/lib/data/reports";
import { countHeldPhotos } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { deadlineText, formatDateTime } from "@/lib/time";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { isConnected } from "@/lib/whatsapp/review-link";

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
  const heldPhotos = await countHeldPhotos(db, viewer);
  const accounts = await countAccounts(db, viewer);
  const kelompok = (await listKelompok(db, viewer)).length;
  const desas = await listDesa(db, viewer);
  const several = desas.length > 1;
  const settings = await getSettings(db);
  const cutOff = settings.whatsappSending && !(await isConnected(getWhatsApp()));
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
      lead={period ? deadlineText(period.deadlineAt, now) : await firstMonthText(db, now)}
      leadIcon="calendar-clock"
      wide
    >
      <div className={styles.columns}>
        <div data-enter="each" className={styles.groups}>
          {(attention.length > 0 || heldPhotos > 0 || cutOff || settings.systemLocked) && (
            <section>
              <h2 className={styles.heading}>Perlu perhatian</h2>
              <Rows>
                {settings.systemLocked && (
                  <Row
                    href={routes.admin.settings}
                    icon="lock"
                    tone="danger"
                    name="Sistem sedang dikunci"
                    detail="Selain admin, semua orang hanya bisa melihat. Buka kuncinya di Pengaturan."
                  />
                )}
                {cutOff && (
                  <Row
                    href={routes.admin.whatsapp}
                    icon="link"
                    tone="danger"
                    name="WhatsApp tidak tersambung"
                    detail="Pesan menunggu paling lama sehari, lalu gagal."
                  />
                )}
                {heldPhotos > 0 && (
                  <Row
                    href={routes.admin.photos}
                    icon="image"
                    tone="warn"
                    name={`${heldPhotos} foto menunggu keputusan Anda`}
                    detail="Pemeriksaan otomatis tidak yakin."
                  />
                )}
                {attention.map((item, i) => (
                  <AttentionRow key={i} item={item} />
                ))}
              </Rows>
            </section>
          )}
          {period && reports.length > 0 && (
            <section>
              <h2 className={styles.heading}>Laporan {period.label}</h2>
              <ReportRows reports={reports} desas={desas} />
            </section>
          )}
          {period && desas.length > 0 && (
            <Rows>
              {desas.map((d) => (
                <Fragment key={d.id}>
                  <Row
                    href={routes.desaStatus(period.key, several ? d.slug : undefined)}
                    icon="chart-column"
                    name={several ? `Papan ${d.name}` : "Papan desa"}
                    detail="Semua kelompok dalam satu lembar, dan laporan desa"
                  />
                  <Row
                    href={routes.desaPeriods(several ? d.slug : undefined)}
                    icon="file-text"
                    name={several ? `Laporan beberapa bulan ${d.name}` : "Laporan beberapa bulan"}
                    detail="Kuartal, semester, sejak Januari, atau pilih sendiri"
                  />
                </Fragment>
              ))}
            </Rows>
          )}
        </div>
        <section data-enter="each">
          <h2 className={styles.heading}>Atur</h2>
          <Rows>
            <Row href={routes.admin.accounts} icon="users-round" name="Akun" detail={`${accounts} akun terdaftar`} />
            <Row href={routes.admin.kelompok} icon="map-pin" name={several ? "Desa dan kelompok" : "Kelompok"} detail={`${several ? `${desas.length} desa, ` : ""}${kelompok} kelompok`} />
            <Row href={routes.admin.months} icon="calendar-clock" name="Bulan" detail="Batas kirim, tutup, dan buka lagi" />
            <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Baca dan unggah PDF" />
            <Row href={routes.admin.faq} icon="circle-question" name="Tanya jawab (FAQ)" detail="Tulis, urutkan, dan sembunyikan" />
            <Row href={routes.admin.whatsapp} icon="send" name="WhatsApp" detail="Nomor pengirim, pesan uji, dan catatan pesan" />
            <Row href={routes.admin.photos} icon="image" name="Foto" detail="Yang ditahan, diterima, dan ditolak" />
            <Row href={routes.admin.history} icon="history" name="Riwayat" detail="Siapa melakukan apa" />
            <Row
              href={routes.admin.settings}
              icon="settings"
              name="Pengaturan"
              detail={`Kunci sistem, ${settings.defaultPasswordPattern ? "pola kata sandi terisi" : "pola kata sandi belum diisi"}, WhatsApp ${settings.whatsappSending ? "menyala" : "mati"}`}
            />
          </Rows>
        </section>
      </div>
    </AppShell>
  );
}
