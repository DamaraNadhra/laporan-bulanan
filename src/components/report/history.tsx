import { useT } from "#use-t";
import { both, type Text } from "@/lib/language";
import { Icon, type IconName } from "@/components/ui/icons";
import type { listReportEvents } from "@/lib/data/reports";
import type { ReportEvent, UserRole } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/time";
import styles from "./report.module.css";

const EVENT: Record<ReportEvent["type"], { text: Text; icon: IconName }> = {
  submitted: { text: both("Dikirim ke KI", "Sent to the KI"), icon: "send" },
  pulled_back: { text: both("Ditarik untuk diperbaiki", "Taken back to fix"), icon: "pencil-line" },
  returned: { text: both("Dikembalikan KI", "Sent back by the KI"), icon: "undo-2" },
  approved: { text: both("Disetujui KI", "Approved by the KI"), icon: "stamp" },
  reopened: { text: both("Dibuka lagi oleh admin", "Reopened by admin"), icon: "key" },
  passed_on: { text: both("Diteruskan ke Wakil KI", "Passed on to a Wakil KI"), icon: "send" },
};

const BY_WAKIL: Partial<typeof EVENT> = {
  returned: { ...EVENT.returned, text: both("Dikembalikan Wakil KI", "Sent back by the Wakil KI") },
  approved: { ...EVENT.approved, text: both("Disetujui Wakil KI", "Approved by the Wakil KI") },
};
const eventOf = (e: { type: ReportEvent["type"]; actorRole: UserRole | null }) => (e.actorRole === "wakil_ki" && BY_WAKIL[e.type]) || EVENT[e.type];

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
            <Icon name={eventOf(e).icon} size={20} />
            <div className={styles.eventText}>
              <strong>
                {e.toName ? t(`Diteruskan ke ${e.toName} (Wakil KI)`, `Passed on to ${e.toName} (Wakil KI)`) : t(eventOf(e).text)}
              </strong>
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
