import { useT } from "#use-t";
import { both, type Text } from "@/lib/language";
import { Icon, type IconName } from "@/components/ui/icons";
import type { listReportEvents } from "@/lib/data/reports";
import type { ReportEvent } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/time";
import styles from "./report.module.css";

const EVENT: Record<ReportEvent["type"], { text: Text; icon: IconName }> = {
  submitted: { text: both("Dikirim ke KI", "Sent to the KI"), icon: "send" },
  pulled_back: { text: both("Ditarik untuk diperbaiki", "Taken back to fix"), icon: "pencil-line" },
  returned: { text: both("Dikembalikan KI", "Sent back by the KI"), icon: "undo-2" },
  approved: { text: both("Disetujui KI", "Approved by the KI"), icon: "stamp" },
  reopened: { text: both("Dibuka lagi oleh admin", "Reopened by admin"), icon: "key" },
};

/** What happened to the report, newest first. */
export function ReportHistory({ events, timezone }: { events: Awaited<ReturnType<typeof listReportEvents>>; timezone: string }) {
  const t = useT();
  if (!events.length) return null;
  return (
    <section>
      <h2 className={styles.heading}>{t("Riwayat", "History")}</h2>
      <ol className={styles.history}>
        {events.toReversed().map((e) => (
          <li key={e.id} className={styles.event}>
            <Icon name={EVENT[e.type].icon} size={20} />
            <div className={styles.eventText}>
              <strong>{t(EVENT[e.type].text)}</strong>
              <span className={styles.eventWhen}>
                {formatDateTime(e.createdAt, timezone, t)}, {t("oleh", "by")} {e.actorName}
              </span>
              {e.note && <span className={styles.eventNote}>{e.note}</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
