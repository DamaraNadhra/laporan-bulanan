import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GrowPage } from "@/components/report/grow-page";
import { RefreshSoon } from "@/components/report/refresh-soon";
import styles from "@/components/report/report.module.css";
import { ButtonLink } from "@/components/ui/button";
import { DrawnCheck } from "@/components/ui/drawn-check";
import { LogoMark } from "@/components/ui/logo";
import { WhatsAppMark } from "@/components/ui/whatsapp-mark";
import { requireViewer } from "@/lib/auth/current";
import { getReport } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { formatDateTime, formatTime } from "@/lib/time";
import { reviewLinkSent } from "@/lib/whatsapp/review-link";
import { orNotFound, refFromPath } from "../load";

export const metadata: Metadata = { title: "Terkirim" };

/** Right after sending. Once the report moves on, this address leads to the report itself. */
export default async function SentPage({ params }: PageProps<"/laporan/[kelompok]/[bulan]/terkirim">) {
  const path = await params;
  const back = routes.report(path.kelompok, path.bulan);
  const viewer = await requireViewer({ returnTo: back });
  const report = await orNotFound(refFromPath(viewer, path).then((ref) => getReport(getDb(), viewer, ref)));
  if (report.state !== "submitted" || !report.submittedAt) redirect(back);
  const link = await reviewLinkSent(getDb(), viewer, report);
  return (
    <GrowPage>
      <main className={styles.sent}>
        <div className={styles.sentBar}>
          <span className={styles.sentPlace}>
            <LogoMark />
            {report.kelompok.name}
          </span>
          <span>{report.period.label}</span>
        </div>
        <div className={styles.sentText}>
          <span className={styles.sentMark}>
            <DrawnCheck size={52} strokeWidth={2.2} />
          </span>
          <h1>Laporan sudah di tangan KI</h1>
          <p>
            Terkirim {formatDateTime(report.submittedAt, report.kelompok.timezone)}. Selama KI belum menyetujui, laporan masih bisa
            ditarik lewat tombol Perbaiki.
          </p>
          {link.sentAt ? (
            <p className={styles.sentLink} role="status">
              <WhatsAppMark size={36} />
              <span>
                <strong>Tautan periksa sudah di KI</strong>
                Lewat WhatsApp, {formatTime(link.sentAt, report.kelompok.timezone)}
              </span>
            </p>
          ) : (
            link.soon && <RefreshSoon />
          )}
        </div>
        <ButtonLink tone="ondark" href={back} data-nav="rise">
          Kembali ke laporan
        </ButtonLink>
      </main>
    </GrowPage>
  );
}
