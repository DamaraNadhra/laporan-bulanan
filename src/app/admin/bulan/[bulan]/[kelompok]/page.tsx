import type { Metadata } from "next";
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
import { formatDateTime, parseMonthKey } from "@/lib/time";
import { orNotFound, requireAdmin } from "../../../access";
import { reopenReportAction } from "../../actions";

export const metadata: Metadata = { title: "Laporan kelompok" };

/** Why there is nothing to open. Null when admin can open it. */
function notNeeded(r: ReportView): string | null {
  switch (r.state) {
    case "upcoming":
      return "Bulan ini belum dimulai.";
    case "submitted":
      return "Laporan sedang di KI. Penerobos bisa menariknya lagi dengan Perbaiki, atau KI mengembalikannya.";
    case "draft":
    case "returned":
    case "reopened":
      return "Laporan ini sudah bisa diisi. Setelah dikirim, KI memeriksanya lagi.";
    default:
      return null;
  }
}

export default async function AdminReportPage({ params }: PageProps<"/admin/bulan/[bulan]/[kelompok]">) {
  const viewer = await requireAdmin();
  const { bulan, kelompok } = await params;
  const month = parseMonthKey(bulan) ?? notFound();
  const db = getDb();
  const { id: kelompokId } = await orNotFound(getKelompok(db, viewer, { slug: kelompok }));
  const report = await orNotFound(getReport(db, viewer, { kelompokId, month }));
  const events = await listReportEvents(db, viewer, { kelompokId, month });
  const names = new Map((await listAccounts(db, viewer)).map((a) => [a.id, a.name]));
  const reason = notNeeded(report);
  return (
    <AppShell
      wide
      left={report.period.label}
      back={routes.admin.month(report.period.key)}
      account={await getAccount(db, viewer)}
      title={`Laporan ${report.kelompok.name}`}
      lead={`${report.late && report.state !== "closed" ? "Terlambat. " : ""}${STATE_LABEL[report.state]}.`}
      hero={<ProgressDots id={`${report.kelompok.slug} ${report.period.key}`} progress={report.progress} />}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>Riwayat</h2>
          {events.length ? (
            <ol className={styles.entries} reversed>
              {events.toReversed().map((e) => (
                <li key={e.id} className={styles.entry}>
                  <p>
                    <strong>{names.get(e.actorId)}</strong> {EVENT_TEXT[e.type]}
                  </p>
                  {e.note && <p className={styles.note}>{e.type === "reopened" ? `Alasan: ${e.note}` : `Catatan: ${e.note}`}</p>}
                  <time dateTime={e.createdAt.toISOString()}>{formatDateTime(e.createdAt, report.kelompok.timezone)} waktu setempat</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.empty}>Belum pernah dikirim.</p>
          )}
        </section>
        <div className={styles.groups}>
          <section>
            <h2 className={styles.heading}>Buka lagi laporan ini</h2>
            {reason ? (
              <p className={styles.empty}>{reason}</p>
            ) : (
              <ActionForm
                action={reopenReportAction.bind(null, kelompokId, report.period.key)}
                submit="Buka lagi"
                pending="Sedang membuka"
                icon="lock-open"
              >
                {report.status === "approved" && (
                  <Warning title="Harus disetujui KI lagi">
                    Selama dibuka, angkanya tidak ikut di halaman dan total desa.
                  </Warning>
                )}
                <TextArea
                  label="Alasannya"
                  name="reason"
                  maxLength={300}
                  hint="Tersimpan di riwayat dan terlihat oleh kelompok ini."
                  placeholder="Misalnya: total jamaah salah ketik"
                  required
                />
              </ActionForm>
            )}
          </section>
          <div className={styles.actions}>
            <ButtonLink href={routes.report(report.kelompok.slug, report.period.key)} tone="outline" icon="file-text">
              Lihat laporan
            </ButtonLink>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
