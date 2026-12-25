import { Icon, type IconName } from "@/components/ui/icons";
import type { listReportEvents } from "@/lib/data/reports";
import type { ReportEvent } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/time";
import styles from "./report.module.css";

const EVENT: Record<ReportEvent["type"], { text: string; icon: IconName }> = {
  submitted: { text: "Dikirim ke KI", icon: "send" },
  pulled_back: { text: "Ditarik untuk diperbaiki", icon: "pencil-line" },
  returned: { text: "Dikembalikan KI", icon: "undo-2" },
  approved: { text: "Disetujui KI", icon: "stamp" },
  reopened: { text: "Dibuka lagi oleh admin", icon: "key" },
};

/** What happened to the report, newest first. */
export function ReportHistory({ events, timezone }: { events: Awaited<ReturnType<typeof listReportEvents>>; timezone: string }) {
  if (!events.length) return null;
  return (
    <section>
      <h2 className={styles.heading}>Riwayat</h2>
      <ol className={styles.history}>
        {events.toReversed().map((e) => (
          <li key={e.id} className={styles.event}>
            <Icon name={EVENT[e.type].icon} size={20} />
            <div className={styles.eventText}>
              <strong>{EVENT[e.type].text}</strong>
              <span className={styles.eventWhen}>
                {formatDateTime(e.createdAt, timezone)}, oleh {e.actorName}
              </span>
              {e.note && <span className={styles.eventNote}>{e.note}</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
