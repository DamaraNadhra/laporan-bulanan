import Link from "next/link";
import { Tag } from "@/components/ui/tag";
import { MessageBubble } from "@/components/whatsapp/message-bubble";
import { getDb } from "@/lib/db/client";
import { both } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { routes } from "@/lib/routes";
import { formatDateTime, SYDNEY } from "@/lib/time";
import { FILTER_LABEL, KIND_LABEL, MESSAGE_STATE, NOTE_TEXT } from "@/lib/whatsapp/labels";
import { canSendAgain, FILTERS, listMessages, type LogFilter } from "@/lib/whatsapp/log";
import { hasPdf } from "@/lib/whatsapp/messages";
import { getOverview } from "../overview";
import { PartPage } from "../parts";
import styles from "../whatsapp.module.css";
import { SendAgainButton } from "./send-again-button";

export const generateMetadata = titled(both("Catatan pesan", "Message log"));

export default async function LogPage({ searchParams }: PageProps<"/admin/whatsapp/log">) {
  const t = await getT();
  const { viewer, counts } = await getOverview();
  const { messages, before: from } = await searchParams;
  const filter: LogFilter = typeof messages === "string" && Object.hasOwn(FILTERS, messages) ? (messages as LogFilter) : "all";
  const before = typeof from === "string" && /^\d{1,9}$/.test(from) ? Number(from) : undefined;
  const log = await listMessages(getDb(), viewer, { filter, before }, undefined, t);
  const page = (name: LogFilter, next?: number) => `${routes.admin.messageLog}?${new URLSearchParams({ messages: name, ...(next && { before: String(next) }) })}`;
  return (
    <PartPage here="log" title={t("Catatan pesan", "Message log")}>
      <div className={styles.log}>
        <p className={styles.intro}>{t("Notifikasi, kode kata sandi, dan pesan uji. Jawaban bot tidak dicatat di sini.", "Notifications, password codes and test messages. What the bot answers is not recorded here.")}</p>
        <nav className={styles.filters} aria-label={t("Saring catatan pesan", "Filter the message log")}>
          {(Object.keys(FILTERS) as LogFilter[]).map((name) => (
            <Link key={name} className={styles.filter} href={page(name)} aria-current={name === filter ? "page" : undefined} scroll={false}>
              {t(FILTER_LABEL[name])} {counts[name]}
            </Link>
          ))}
        </nav>
        {log.messages.length === 0 ? (
          <p className={styles.intro}>
            {filter === "all"
              ? t("Belum ada pesan. Pesan muncul di sini saat laporan dikirim ke KI, disetujui, dikembalikan, atau saat ada pengingat.", "No messages yet. They appear here when a report is sent to the KI, approved or sent back, or when there is a reminder.")
              : t("Tidak ada pesan di bagian ini.", "No messages in this part.")}
          </p>
        ) : (
          <ul className={styles.messages}>
            {log.messages.map((m) => (
              <li key={m.id}>
                <details className={styles.message}>
                  <summary data-wash className={styles.summary}>
                    <span className={styles.what}>
                      <strong className={styles.name}>{t(KIND_LABEL[m.kind])}</strong>
                      <span className={styles.detail}>
                        {m.to ?? `+${m.phone}`}. {m.state === "waiting" && `${t("Rencananya", "Planned for")} `}
                        {formatDateTime(m.at, m.timezone, t)}
                        {m.timezone !== SYDNEY && ` ${t("waktu setempat", "local time")}`}
                      </span>
                    </span>
                    <Tag tone={MESSAGE_STATE[m.state].tone}>{t(MESSAGE_STATE[m.state].label)}</Tag>
                  </summary>
                  <div className={styles.body}>
                    {m.note && <p>{t(NOTE_TEXT[m.note])}</p>}
                    <MessageBubble body={m.body} />
                    {hasPdf(m.kind) && <p className={styles.detail}>{t("Dengan PDF laporannya. PDF dibuat saat dikirim dan tidak disimpan.", "With the PDF of the report. The PDF is made when it is sent and is not kept.")}</p>}
                    <p className={styles.detail}>{t("Nomor tujuan", "To")}: +{m.phone}</p>
                    {m.kind === "reset_code" && <p className={styles.detail}>{t("Kodenya hanya ada di pesan yang dikirim. Di sini tidak pernah dicatat.", "The code is only in the message that was sent. It is never recorded here.")}</p>}
                    {canSendAgain(m.kind) && (m.state === "failed" || m.state === "unknown") && <SendAgainButton id={m.id} uncertain={m.state === "unknown"} />}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        {(log.next || before) && (
          <div className={styles.pager}>
            {before && <Link href={page(filter)}>{t("Yang terbaru", "Newest")}</Link>}
            {log.next && <Link href={page(filter, log.next)}>{t("Pesan yang lebih lama", "Older messages")}</Link>}
          </div>
        )}
      </div>
    </PartPage>
  );
}
