import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { ITEM_ICON } from "@/components/ui/icons";
import { ItemCard, SummaryLine } from "@/components/ui/item-card";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { listOpenPeriods } from "@/lib/data/periods";
import { getReport, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { ITEM_HINT, ITEM_LABEL } from "@/lib/labels";
import type { Viewer } from "@/lib/permissions";
import { isEditable } from "@/lib/report/state";
import { itemSummary } from "@/lib/report/summary";
import { emptyFigures } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { deadlineText, formatDateTime } from "@/lib/time";
import styles from "./home.module.css";
import { NotulenLink } from "./notulen-link";

/** The oldest open month that still needs work, otherwise the newest. */
async function reportToShow(viewer: Viewer, kelompokId: number, now: Date) {
  const db = getDb();
  let report: ReportView | null = null;
  for (const month of await listOpenPeriods(db, now)) {
    report = await getReport(db, viewer, { kelompokId, month }, now);
    if (report.status !== "approved") break;
  }
  return report;
}

function heading(r: ReportView, viewer: Viewer): string {
  const { done, total, missing } = r.progress;
  if (viewer.role === "ki") {
    if (r.state === "submitted") return "Laporan siap Anda periksa";
    if (r.status === "approved") return "Laporan sudah Anda setujui";
    if (r.state === "returned") return "Laporan sedang diperbaiki";
    return "Belum ada yang perlu diperiksa";
  }
  if (r.state === "submitted") return "Laporan sudah di tangan KI";
  if (r.status === "approved") return "Laporan sudah disetujui KI";
  if (r.state === "closed") return "Bulan ini sudah ditutup";
  if (r.state === "returned") return "KI minta laporan diperbaiki";
  if (done === 0) return `Laporan ${r.period.label} belum diisi`;
  if (missing.length) return `Tinggal ${total - done} lagi, lalu kirim`;
  return viewer.role === "penerobos" ? "Sudah lengkap, tinggal kirim" : "Sudah lengkap, tunggu dikirim penerobos";
}

function lead(r: ReportView, now: Date): string {
  const local = (date: Date) => `${formatDateTime(date, r.kelompok.timezone)} waktu setempat`;
  if (r.state === "submitted" && r.submittedAt) return `Terkirim ${local(r.submittedAt)}.`;
  if (r.state === "approved" && r.graceEndsAt) return `Masih bisa diperbaiki sampai ${local(r.graceEndsAt)}.`;
  if (r.state === "locked" && r.approvedAt) return `Disetujui ${local(r.approvedAt)}. Laporan sudah terkunci.`;
  if (r.state === "closed") return "Laporan tidak bisa diubah lagi. Minta admin kalau perlu dibuka.";
  return deadlineText(r.period.deadlineAt, now);
}

function action(r: ReportView, viewer: Viewer): string {
  if (viewer.role === "ki") return r.state === "submitted" ? "Periksa laporan" : "Lihat laporan";
  if (!isEditable(r.state)) return "Lihat laporan";
  const next = r.progress.missing[0];
  if (r.state === "returned") return "Perbaiki laporan";
  if (next) return `${r.progress.done ? "Lanjut" : "Mulai"} isi ${ITEM_LABEL[next].toLowerCase()}`;
  return viewer.role === "penerobos" ? "Periksa, lalu kirim ke KI" : "Lihat laporan";
}

export async function KelompokHome({ viewer }: { viewer: Viewer }) {
  if (viewer.kelompokId === null) throw new NotFoundError("Tidak ditemukan.");
  const now = new Date();
  const account = await getAccount(getDb(), viewer);
  const report = await reportToShow(viewer, viewer.kelompokId, now);
  if (!report) {
    return (
      <AppShell left={account.role} account={account} title="Belum ada bulan yang bisa diisi">
        <p>Laporan pertama akan muncul di sini saat bulannya dibuka.</p>
      </AppShell>
    );
  }

  const figures = report.figures ?? emptyFigures();
  const href = routes.report(report.kelompok.slug, report.period.key);
  const finished = report.progress.items.filter((i) => i.done);
  return (
    <AppShell
      left={report.kelompok.name}
      right={report.period.label}
      account={account}
      title={heading(report, viewer)}
      lead={lead(report, now)}
      leadIcon="calendar-clock"
      hero={<ProgressDots progress={report.progress} />}
      footer={<ButtonLink href={href}>{action(report, viewer)}</ButtonLink>}
    >
      <div className={styles.groups}>
        {report.returnNote && <Warning title="Catatan KI">{report.returnNote}</Warning>}
        {report.progress.missing.length > 0 && (
          <section>
            <h2 className={`${styles.heading} ${styles.todo}`}>Belum diisi</h2>
            <div className={styles.cards}>
              {report.progress.missing.map((item) => (
                <ItemCard key={item} icon={ITEM_ICON[item]} name={ITEM_LABEL[item]} hint={ITEM_HINT[item]} href={href} />
              ))}
            </div>
          </section>
        )}
        {finished.length > 0 && (
          <section>
            <h2 className={styles.heading}>Sudah selesai</h2>
            {finished.map(({ key }) => (
              <SummaryLine key={key} icon={ITEM_ICON[key]} name={ITEM_LABEL[key]} value={itemSummary(figures, key)} />
            ))}
          </section>
        )}
        <NotulenLink />
      </div>
    </AppShell>
  );
}
