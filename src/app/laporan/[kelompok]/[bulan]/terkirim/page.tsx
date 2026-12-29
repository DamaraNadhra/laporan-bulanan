import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { redirect } from "next/navigation";
import { BarMonth } from "@/components/report/bar-month";
import { GrowPage } from "@/components/report/grow-page";
import { RefreshSoon } from "@/components/report/refresh-soon";
import styles from "@/components/report/report.module.css";
import { ButtonLink } from "@/components/ui/button";
import { DrawnCheck } from "@/components/ui/drawn-check";
import { LanguageButton } from "@/components/ui/language-button";
import { LogoMark } from "@/components/ui/logo";
import { WhatsAppMark } from "@/components/ui/whatsapp-mark";
import { requireViewer } from "@/lib/auth/current";
import { getReport } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { formatDateTime, formatTime } from "@/lib/time";
import { reviewLinkSent } from "@/lib/whatsapp/review-link";
import { orNotFound, refFromPath } from "../load";

export const generateMetadata = titled(both("Terkirim", "Sent"));

/** Right after sending. Once the report moves on, this address leads to the report itself. */
export default async function SentPage({ params }: PageProps<"/laporan/[kelompok]/[bulan]/terkirim">) {
  const t = await getT();
  const path = await params;
  const back = routes.report(path.kelompok, path.bulan);
  const viewer = await requireViewer({ returnTo: back });
  const report = await orNotFound(refFromPath(viewer, path).then((ref) => getReport(getDb(), viewer, ref)));
  if (report.state !== "submitted" || !report.submittedAt) redirect(back);
  const link = await reviewLinkSent(getDb(), viewer, report);
  const sentAt = formatDateTime(report.submittedAt, report.kelompok.timezone, t);
  return (
    <GrowPage>
      <main className={styles.sent}>
        <div className={styles.sentBar}>
          <span className={styles.sentPlace}>
            <LogoMark />
            {report.kelompok.name}
          </span>
          <span className={styles.sentRight}>
            <BarMonth month={report.period} />
            <LanguageButton />
          </span>
        </div>
        <div className={styles.sentText}>
          <span className={styles.sentMark}>
            <DrawnCheck size={52} strokeWidth={2.2} />
          </span>
          <h1>{t("Laporan sudah di tangan KI", "The report is with the KI")}</h1>
          <p>
            {t(`Terkirim ${sentAt}. Selama KI belum menyetujui, laporan masih bisa ditarik lewat tombol Perbaiki.`, `Sent ${sentAt}. As long as the KI has not approved it, you can take the report back with the button Fix.`)}
          </p>
          {link.sentAt ? (
            <p className={styles.sentLink} role="status">
              <WhatsAppMark size={36} />
              <span>
                <strong>{t("Tautan periksa sudah di KI", "The KI has the link to check it")}</strong>
                {t("Lewat WhatsApp", "By WhatsApp")}, {formatTime(link.sentAt, report.kelompok.timezone, t)}
              </span>
            </p>
          ) : (
            link.soon && <RefreshSoon />
          )}
        </div>
        <ButtonLink tone="ondark" href={back} data-nav="rise">
          {t("Kembali ke laporan", "Back to the report")}
        </ButtonLink>
      </main>
    </GrowPage>
  );
}
