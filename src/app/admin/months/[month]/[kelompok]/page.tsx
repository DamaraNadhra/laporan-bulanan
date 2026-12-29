import { getT, titled } from "@/lib/language/server";
import { both, type Translate } from "@/lib/language";
import { notFound } from "next/navigation";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { TextArea } from "@/components/ui/field";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { getKelompok } from "@/lib/data/kelompok";
import { EVENT_TEXT } from "@/lib/data/history";
import { listAccounts } from "@/lib/data/accounts";
import { getReport, listReportEvents, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { STATE_LABEL } from "@/lib/labels";
import { routes } from "@/lib/routes";
import { formatDateTime, parseMonthKey, monthLabel } from "@/lib/time";
import { orNotFound, requireAdmin } from "../../../access";
import { reopenReportAction } from "../../actions";

export const generateMetadata = titled(both("Laporan kelompok", "Kelompok report"));

/** Why there is nothing to open. Null when admin can open it. */
function notNeeded(r: ReportView, t: Translate): string | null {
  switch (r.state) {
    case "upcoming":
      return t("Bulan ini belum dimulai.", "This month has not started yet.");
    case "submitted":
      return t("Laporan sedang di KI. Penerobos bisa menariknya lagi dengan Perbaiki, atau KI mengembalikannya.", "The report is with the KI. The penerobos can take it back with Fix, or the KI can send it back.");
    case "draft":
    case "returned":
    case "reopened":
      return t("Laporan ini sudah bisa diisi. Setelah dikirim, KI memeriksanya lagi.", "This report can already be filled in. After it is sent, the KI checks it again.");
    default:
      return null;
  }
}

export default async function AdminReportPage({ params }: PageProps<"/admin/months/[month]/[kelompok]">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const { month: key, kelompok } = await params;
  const month = parseMonthKey(key) ?? notFound();
  const db = getDb();
  const { id: kelompokId } = await orNotFound(getKelompok(db, viewer, { slug: kelompok }));
  const report = await orNotFound(getReport(db, viewer, { kelompokId, month }));
  const events = await listReportEvents(db, viewer, { kelompokId, month });
  const names = new Map((await listAccounts(db, viewer)).map((a) => [a.id, a.name]));
  const reason = notNeeded(report, t);
  return (
    <AppShell
      wide
      left={monthLabel(report.period, t)}
      back={routes.admin.month(report.period.key)}
      account={await getAccount(db, viewer)}
      title={t(`Laporan ${report.kelompok.name}`, `${report.kelompok.name} report`)}
      lead={`${report.late && report.state !== "closed" ? t("Terlambat. ", "Late. ") : ""}${t(STATE_LABEL[report.state])}.`}
      hero={<ProgressDots id={`${report.kelompok.slug} ${report.period.key}`} progress={report.progress} />}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>{t("Riwayat", "History")}</h2>
          {events.length ? (
            <ol className={styles.entries} reversed>
              {events.toReversed().map((e) => (
                <li key={e.id} className={styles.entry}>
                  <p>
                    <strong>{names.get(e.actorId)}</strong> {t(EVENT_TEXT[e.type])}
                  </p>
                  {e.note && <p className={styles.note}>{e.type === "reopened" ? t(`Alasan: ${e.note}`, `Reason: ${e.note}`) : t(`Catatan: ${e.note}`, `Note: ${e.note}`)}</p>}
                  <time dateTime={e.createdAt.toISOString()}>{formatDateTime(e.createdAt, report.kelompok.timezone, t)} {t("waktu setempat", "local time")}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.empty}>{t("Belum pernah dikirim.", "Never sent yet.")}</p>
          )}
        </section>
        <div className={styles.groups}>
          <section>
            <h2 className={styles.heading}>{t("Buka lagi laporan ini", "Reopen this report")}</h2>
            {reason ? (
              <p className={styles.empty}>{reason}</p>
            ) : (
              <ActionForm
                action={reopenReportAction.bind(null, kelompokId, report.period.key)}
                submit={t("Buka lagi", "Reopen")}
                pending={t("Sedang membuka", "Opening")}
                icon="lock-open"
              >
                {report.status === "approved" && (
                  <Warning title={t("Harus disetujui KI lagi", "The KI has to approve it again")}>
                    {t("Selama dibuka, angkanya tidak ikut di halaman dan total desa.", "While it is open, its numbers are left out of the desa pages and totals.")}
                  </Warning>
                )}
                <TextArea
                  label={t("Alasannya", "The reason")}
                  name="reason"
                  maxLength={300}
                  hint={t("Tersimpan di riwayat dan terlihat oleh kelompok ini.", "Kept in the history, and this kelompok can see it.")}
                  placeholder={t("Misalnya: total jamaah salah ketik", "For example: a typo in the number of members")}
                  required
                />
              </ActionForm>
            )}
          </section>
          <div className={styles.actions}>
            <ButtonLink href={routes.report(report.kelompok.slug, report.period.key)} tone="outline" icon="file-text">
              {t("Lihat laporan", "See the report")}
            </ButtonLink>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
