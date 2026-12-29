import type { Translate } from "@/lib/language";
import { getT } from "@/lib/language/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { Warning } from "@/components/ui/warning";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { canManageWhatsApp } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { formatDateTime, SYDNEY } from "@/lib/time";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { FILTER_LABEL, KIND_LABEL, MESSAGE_STATE, NOTE_TEXT } from "@/lib/whatsapp/labels";
import { asRead, hasPdf } from "@/lib/whatsapp/messages";
import { canSendAgain, countMessages, FILTERS, listMessages, listWithoutPhone, type LogFilter } from "@/lib/whatsapp/log";
import { hasAppUrl } from "@/lib/whatsapp/notices";
import type { ConnectionState } from "@/lib/whatsapp/types";
import { ConnectionPanel } from "./connection-panel";
import { SendAgainButton } from "./send-again-button";
import { TestForm } from "./test-form";
import styles from "./whatsapp.module.css";

export const metadata: Metadata = { title: "WhatsApp" };

function heading(state: ConnectionState, sending: boolean, t: Translate) {
  if (state === "not_configured") return t("WhatsApp belum dipasang di server", "WhatsApp is not set up on the server yet");
  if (state === "unreachable") return t("Server WhatsApp tidak menjawab", "The WhatsApp server does not answer");
  if (state !== "working") return t("WhatsApp belum tersambung", "WhatsApp is not connected yet");
  return sending ? t("WhatsApp tersambung dan mengirim", "WhatsApp is connected and sending") : t("WhatsApp tersambung, pengiriman masih mati", "WhatsApp is connected, sending is still off");
}

function MessageBubble({ body }: { body: string }) {
  const { text, closing } = asRead(body);
  return (
    <p className={styles.bubble} lang="id">
      {text}
      {closing && (
        <>
          {"\n\n"}
          <em>{closing}</em>
        </>
      )}
    </p>
  );
}

export default async function WhatsAppPage({ searchParams }: PageProps<"/admin/whatsapp">) {
  const t = await getT();
  const viewer = await requireViewer();
  if (!canManageWhatsApp(viewer)) notFound();
  const { messages, before: from } = await searchParams;
  const filter: LogFilter = typeof messages === "string" && Object.hasOwn(FILTERS, messages) ? (messages as LogFilter) : "all";
  const before = typeof from === "string" && /^\d{1,9}$/.test(from) ? Number(from) : undefined;

  const db = getDb();
  const [connection, { whatsappSending }, log, counts, withoutPhone, account] = await Promise.all([
    getWhatsApp().connection(),
    getSettings(db),
    listMessages(db, viewer, { filter, before }, undefined, t),
    countMessages(db, viewer),
    listWithoutPhone(db, viewer, t),
    getAccount(db, viewer),
  ]);
  const page = (name: LogFilter, next?: number) =>
    `${routes.admin.whatsapp}?${new URLSearchParams({ messages: name, ...(next && { before: String(next) }) })}#log`;

  return (
    <AppShell
      left="WhatsApp"
      back={routes.home}
      account={account}
      title={heading(connection.state, whatsappSending, t)}
      lead={
        whatsappSending
          ? t("Tautan periksa, PDF laporan yang disetujui, pengingat, dan kode kata sandi dikirim ke nomor HP di akun.", "Links to check a report, PDFs of approved reports, reminders and password codes go to the phone numbers in the accounts.")
          : t("Selama pengiriman mati, pesan hanya dicatat. Yang sudah tercatat tidak dikirim belakangan.", "While sending is off, messages are only recorded. What is recorded is not sent later.")
      }
    >
      <div data-enter="each" className={styles.groups}>
        {whatsappSending && !hasAppUrl() && (
          <Warning title={t("Alamat situs belum diatur", "The address of this site is not set")} tone="danger">
            {t("Tautan di pesan belum bisa dibuat, jadi pesan hanya dicatat. Isi APP_URL di server.", "Links in messages cannot be made yet, so messages are only recorded. Set APP_URL on the server.")}
          </Warning>
        )}

        {!whatsappSending && connection.state === "working" && (
          <ButtonLink tone="outline" href={routes.admin.settings}>
            {t("Nyalakan pengiriman di Pengaturan", "Turn on sending in Settings")}
          </ButtonLink>
        )}

        <div className={styles.columns}>
          <section>
            <h2 className={styles.heading}>{t("Nomor yang mengirim", "The sending number")}</h2>
            <ConnectionPanel initial={connection} />
          </section>
          <section>
            <h2 className={styles.heading}>{t("Pesan uji", "Test message")}</h2>
            <TestForm />
          </section>
        </div>

        {withoutPhone.length > 0 && (
          <section>
            <h2 className={styles.heading}>{t("Tidak dapat pesan", "Getting no messages")}</h2>
            <p className={styles.intro}>
              {t("Akun ini belum punya nomor HP", "These accounts have no phone number yet")}: {withoutPhone.map((p) => p.label).join(", ")}.
            </p>
          </section>
        )}

        <section id="log" className={styles.log}>
          <h2 className={styles.heading}>{t("Catatan pesan", "Message log")}</h2>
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
        </section>
      </div>
    </AppShell>
  );
}
