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

function heading(state: ConnectionState, sending: boolean) {
  if (state === "not_configured") return "WhatsApp belum dipasang di server";
  if (state === "unreachable") return "Server WhatsApp tidak menjawab";
  if (state !== "working") return "WhatsApp belum tersambung";
  return sending ? "WhatsApp tersambung dan mengirim" : "WhatsApp tersambung, pengiriman masih mati";
}

function MessageBubble({ body }: { body: string }) {
  const { text, closing } = asRead(body);
  return (
    <p className={styles.bubble}>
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
  const viewer = await requireViewer();
  if (!canManageWhatsApp(viewer)) notFound();
  const { pesan, sebelum } = await searchParams;
  const filter: LogFilter = typeof pesan === "string" && Object.hasOwn(FILTERS, pesan) ? (pesan as LogFilter) : "semua";
  const before = typeof sebelum === "string" && /^\d{1,9}$/.test(sebelum) ? Number(sebelum) : undefined;

  const db = getDb();
  const [connection, { whatsappSending }, log, counts, withoutPhone, account] = await Promise.all([
    getWhatsApp().connection(),
    getSettings(db),
    listMessages(db, viewer, { filter, before }),
    countMessages(db, viewer),
    listWithoutPhone(db, viewer),
    getAccount(db, viewer),
  ]);
  const page = (name: LogFilter, next?: number) =>
    `/admin/whatsapp?${new URLSearchParams({ pesan: name, ...(next && { sebelum: String(next) }) })}#catatan`;

  return (
    <AppShell
      left="WhatsApp"
      back={routes.home}
      account={account}
      title={heading(connection.state, whatsappSending)}
      lead={
        whatsappSending
          ? "Tautan periksa, PDF laporan yang disetujui, pengingat, dan kode kata sandi dikirim ke nomor HP di akun."
          : "Selama pengiriman mati, pesan hanya dicatat. Yang sudah tercatat tidak dikirim belakangan."
      }
    >
      <div data-enter="each" className={styles.groups}>
        {whatsappSending && !hasAppUrl() && (
          <Warning title="Alamat situs belum diatur" tone="danger">
            Tautan di pesan belum bisa dibuat, jadi pesan hanya dicatat. Isi APP_URL di server.
          </Warning>
        )}

        {!whatsappSending && connection.state === "working" && (
          <ButtonLink tone="outline" href={routes.admin.settings}>
            Nyalakan pengiriman di Pengaturan
          </ButtonLink>
        )}

        <div className={styles.columns}>
          <section>
            <h2 className={styles.heading}>Nomor yang mengirim</h2>
            <ConnectionPanel initial={connection} />
          </section>
          <section>
            <h2 className={styles.heading}>Pesan uji</h2>
            <TestForm />
          </section>
        </div>

        {withoutPhone.length > 0 && (
          <section>
            <h2 className={styles.heading}>Tidak dapat pesan</h2>
            <p className={styles.intro}>Akun ini belum punya nomor HP: {withoutPhone.map((p) => p.label).join(", ")}.</p>
          </section>
        )}

        <section id="catatan" className={styles.log}>
          <h2 className={styles.heading}>Catatan pesan</h2>
          <nav className={styles.filters} aria-label="Saring catatan pesan">
            {(Object.keys(FILTERS) as LogFilter[]).map((name) => (
              <Link key={name} className={styles.filter} href={page(name)} aria-current={name === filter ? "page" : undefined} scroll={false}>
                {FILTER_LABEL[name]} {counts[name]}
              </Link>
            ))}
          </nav>
          {log.messages.length === 0 ? (
            <p className={styles.intro}>
              {filter === "semua"
                ? "Belum ada pesan. Pesan muncul di sini saat laporan dikirim ke KI, disetujui, dikembalikan, atau saat ada pengingat."
                : "Tidak ada pesan di bagian ini."}
            </p>
          ) : (
            <ul className={styles.messages}>
              {log.messages.map((m) => (
                <li key={m.id}>
                  <details className={styles.message}>
                    <summary data-wash className={styles.summary}>
                      <span className={styles.what}>
                        <strong className={styles.name}>{KIND_LABEL[m.kind]}</strong>
                        <span className={styles.detail}>
                          {m.to ?? `+${m.phone}`}. {m.state === "waiting" ? "Rencananya " : ""}
                          {formatDateTime(m.at, m.timezone)}
                          {m.timezone === SYDNEY ? "" : " waktu setempat"}
                        </span>
                      </span>
                      <Tag tone={MESSAGE_STATE[m.state].tone}>{MESSAGE_STATE[m.state].label}</Tag>
                    </summary>
                    <div className={styles.body}>
                      {m.note && <p>{NOTE_TEXT[m.note]}</p>}
                      <MessageBubble body={m.body} />
                      {hasPdf(m.kind) && <p className={styles.detail}>Dengan PDF laporannya. PDF dibuat saat dikirim dan tidak disimpan.</p>}
                      <p className={styles.detail}>Nomor tujuan: +{m.phone}</p>
                      {m.kind === "reset_code" && <p className={styles.detail}>Kodenya hanya ada di pesan yang dikirim. Di sini tidak pernah dicatat.</p>}
                      {canSendAgain(m.kind) && (m.state === "failed" || m.state === "unknown") && <SendAgainButton id={m.id} uncertain={m.state === "unknown"} />}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          {(log.next || before) && (
            <div className={styles.pager}>
              {before && <Link href={page(filter)}>Yang terbaru</Link>}
              {log.next && <Link href={page(filter, log.next)}>Pesan yang lebih lama</Link>}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
