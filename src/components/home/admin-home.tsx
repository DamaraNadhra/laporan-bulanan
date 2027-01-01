import { getT } from "@/lib/language/server";
import { BarMonth } from "@/components/report/bar-month";
import { useT } from "#use-t";
import { plural } from "@/lib/language";
import clsx from "clsx";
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
import { deadlineText, formatDateTime, monthLabel } from "@/lib/time";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { isConnected } from "@/lib/whatsapp/review-link";

function AttentionRow({ item }: { item: Attention }) {
  const t = useT();
  switch (item.kind) {
    case "late":
      return (
        <Row
          href={routes.admin.month(item.period.key)}
          icon="calendar-clock"
          tone="danger"
          name={t(`${item.reports.length} laporan ${monthLabel(item.period, t)} terlambat`, `${plural(item.reports.length, "report")} for ${monthLabel(item.period, t)} late`)}
          detail={item.reports.map((r) => r.kelompok.name).join(", ")}
        />
      );
    case "reopened":
      return (
        <Row
          href={routes.admin.report(item.report.kelompok.slug, item.report.period.key)}
          icon="lock-open"
          tone="warn"
          name={t(`${item.report.kelompok.name} ${monthLabel(item.report.period, t)} masih dibuka`, `${item.report.kelompok.name} is still open for ${monthLabel(item.report.period, t)}`)}
          detail={t("Anda membukanya lagi, dan laporannya belum dikirim ulang.", "You reopened it, and the report has not been sent again.")}
        />
      );
    case "waiting":
      return (
        <Row
          href={routes.admin.report(item.report.kelompok.slug, item.report.period.key)}
          icon="clock"
          tone="warn"
          name={t(`KI ${item.report.kelompok.name} belum memeriksa`, `The KI of ${item.report.kelompok.name} has not checked it yet`)}
          detail={
            item.report.submittedAt &&
            t(`Laporan ${monthLabel(item.report.period, t)} menunggu sejak ${formatDateTime(item.report.submittedAt, item.report.kelompok.timezone, t)}`, `The ${monthLabel(item.report.period, t)} report has been waiting since ${formatDateTime(item.report.submittedAt, item.report.kelompok.timezone, t)}`)
          }
        />
      );
    case "no_kelompok":
      return <Row href={routes.admin.newKelompok} icon="plus" tone="warn" name={t("Tambah kelompok pertama", "Add the first kelompok")} detail={t("Setelah itu buatkan akunnya.", "Then create its accounts.")} />;
    case "no_account":
      return (
        <Row
          href={`${routes.admin.newAccount}?kelompok=${item.kelompok.slug}&role=${item.role}`}
          icon="user-plus"
          tone="warn"
          name={t(`${item.kelompok.name} belum punya ${item.role === "ki" ? "KI" : "penerobos"}`, `${item.kelompok.name} has no ${item.role === "ki" ? "KI" : "penerobos"} yet`)}
          detail={t("Buatkan akunnya", "Create the account")}
        />
      );
    case "no_phone":
      return (
        <Row
          href={routes.admin.accountsWithoutPhone}
          icon="users-round"
          tone="warn"
          name={t(`${item.count} akun belum punya nomor HP`, `${plural(item.count, "account has", "accounts have")} no phone number yet`)}
          detail={t("Tanpa nomor HP, penerobos, KI, dan Wakil KI tidak mendapat pesan WhatsApp.", "Without a phone number, a penerobos, KI or Wakil KI gets no WhatsApp messages.")}
        />
      );
  }
}

/** Where this month stands, what needs admin, and the way to everything admin sets up. */
export async function AdminHome({ viewer }: { viewer: Viewer }) {
  const t = await getT();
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
    ? t("Mulai dengan menambah kelompok", "Start by adding a kelompok")
    : !period
      ? t("Belum ada bulan yang dibuka", "No month is open yet")
      : arrived === reports.length
        ? t("Semua laporan sudah masuk", "Every report is in")
        : t(`${arrived} dari ${reports.length} laporan sudah masuk`, `${arrived} of ${reports.length} reports are in`);
  return (
    <AppShell
      left={t("Admin", "Admin")}
      right={period && <BarMonth month={period} />}
      account={await getAccount(db, viewer)}
      title={title}
      lead={period ? deadlineText(period.deadlineAt, now, t) : await firstMonthText(db, now, t)}
      leadIcon="calendar-clock"
      wide
    >
      <div className={clsx(styles.columns, styles.home)}>
        <div data-enter="each" className={styles.groups}>
          {(attention.length > 0 || heldPhotos > 0 || cutOff || settings.systemLocked) && (
            <section>
              <h2 className={styles.heading}>{t("Perlu perhatian", "Needs attention")}</h2>
              <Rows>
                {settings.systemLocked && (
                  <Row
                    href={routes.admin.settings}
                    icon="lock"
                    tone="danger"
                    name={t("Sistem sedang dikunci", "The system is locked")}
                    detail={t("Selain admin, semua orang hanya bisa melihat. Buka kuncinya di Pengaturan.", "Everyone but admin can only look. Unlock it in Settings.")}
                  />
                )}
                {cutOff && (
                  <Row
                    href={routes.admin.whatsappNumber}
                    icon="link"
                    tone="danger"
                    name={t("WhatsApp tidak tersambung", "WhatsApp is not connected")}
                    detail={t("Pesan menunggu paling lama sehari, lalu gagal.", "Messages wait for up to a day, then fail.")}
                  />
                )}
                {heldPhotos > 0 && (
                  <Row
                    href={routes.admin.photos}
                    icon="image"
                    tone="warn"
                    name={t(`${heldPhotos} foto menunggu keputusan Anda`, `${plural(heldPhotos, "photo is", "photos are")} waiting for your decision`)}
                    detail={t("Pemeriksaan otomatis tidak yakin.", "The automatic check is not sure.")}
                  />
                )}
                {attention.map((item, i) => (
                  <AttentionRow key={i} item={item} />
                ))}
              </Rows>
            </section>
          )}
          {period && reports.length > 0 && (
            <section className={styles.main}>
              <h2 className={styles.heading}>{t(`Laporan ${monthLabel(period, t)}`, `${monthLabel(period, t)} reports`)}</h2>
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
                    name={several ? t(`Papan ${d.name}`, `${d.name} board`) : t("Papan desa", "Desa board")}
                    detail={t("Semua kelompok dalam satu lembar, dan laporan desa", "Every kelompok on one sheet, and the desa report")}
                  />
                  <Row
                    href={routes.desaPeriods(several ? d.slug : undefined)}
                    icon="file-text"
                    name={several ? t(`Laporan beberapa bulan ${d.name}`, `${d.name} report over several months`) : t("Laporan beberapa bulan", "Report over several months")}
                    detail={t("Kuartal, semester, sejak Januari, atau pilih sendiri", "Quarter, half-year, since January, or choose your own")}
                  />
                </Fragment>
              ))}
            </Rows>
          )}
        </div>
        <section data-enter="each" className="phone-only">
          <h2 className={styles.heading}>{t("Atur", "Manage")}</h2>
          <Rows>
            <Row href={routes.admin.accounts} icon="users-round" name={t("Akun", "Accounts")} detail={t(`${accounts} akun terdaftar`, `${plural(accounts, "account")} in use`)} />
            <Row href={routes.admin.kelompok} icon="map-pin" name={several ? t("Desa dan kelompok", "Desa and kelompok") : t("Kelompok", "Kelompok")} detail={t(`${several ? `${desas.length} desa, ` : ""}${kelompok} kelompok`, `${several ? `${desas.length} desa, ` : ""}${kelompok} kelompok`)} />
            <Row href={routes.admin.months} icon="calendar-clock" name={t("Bulan", "Months")} detail={t("Batas kirim, tutup, dan buka lagi", "Deadline, close and reopen")} />
            <Row href={routes.notulen} icon="file-text" name={t("Notulen", "Notulen")} detail={t("Baca dan unggah PDF", "Read and upload PDFs")} />
            <Row href={routes.admin.faq} icon="circle-question" name={t("Tanya jawab (FAQ)", "Questions and answers (FAQ)")} detail={t("Tulis, urutkan, dan sembunyikan", "Write, sort and hide")} />
            <Row href={routes.admin.whatsapp} icon="send" name="WhatsApp" detail={t(`Notifikasi ${settings.whatsappSending ? "menyala" : "mati"}, bot ${settings.botOn ? "menyala" : "mati"}`, `Notifications ${settings.whatsappSending ? "on" : "off"}, bot ${settings.botOn ? "on" : "off"}`)} />
            <Row href={routes.admin.photos} icon="image" name={t("Foto", "Photos")} detail={t("Yang ditahan, diterima, dan ditolak", "Held, accepted and refused")} />
            <Row href={routes.admin.history} icon="history" name={t("Riwayat", "History")} detail={t("Siapa melakukan apa", "Who did what")} />
            <Row
              href={routes.admin.settings}
              icon="settings"
              name={t("Pengaturan", "Settings")}
              detail={t(`Kunci sistem, ${settings.defaultPasswordPattern ? "pola kata sandi terisi" : "pola kata sandi belum diisi"}`, `System lock, ${settings.defaultPasswordPattern ? "password pattern set" : "no password pattern yet"}`)}
            />
          </Rows>
        </section>
      </div>
    </AppShell>
  );
}
