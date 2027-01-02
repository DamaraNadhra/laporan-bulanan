import Link from "next/link";
import { Warning } from "@/components/ui/warning";
import { defaultDeadline } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { both, plural } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { routes } from "@/lib/routes";
import { SYDNEY, wallClock } from "@/lib/time";
import { exampleMessages } from "@/lib/whatsapp/examples";
import { listWithoutPhone } from "@/lib/whatsapp/log";
import { hasAppUrl } from "@/lib/whatsapp/notices";
import { getOverview } from "../overview";
import { PartPage } from "../parts";
import { noticesTitle, reached } from "../states";
import { NoticeList } from "./notice-list";
import styles from "./notifications.module.css";
import { SendingButton } from "./sending-button";
import { AUDIENCE } from "./steps";

export const generateMetadata = titled(both("Notifikasi", "Notifications"));

export default async function NoticesPage() {
  const t = await getT();
  const { viewer, settings, notices } = await getOverview();
  const { sending, on, people, reach, locked } = notices;
  const month = wallClock(new Date(), SYDNEY);
  const examples = exampleMessages(month, defaultDeadline(month, settings), t);
  const told = reached(reach, t);
  const [ki, wakil, penerobos, admin] = [people.ki.without.length, people.wakil_ki.without.length, people.penerobos.without.length, people.admin.without.length];
  const without = ki + wakil + penerobos + admin;
  const who = [ki && `${ki} ${t(AUDIENCE.ki)}`, wakil && `${wakil} ${t(AUDIENCE.wakil_ki)}`, penerobos && `${penerobos} penerobos`, admin && `${admin} admin`].filter(Boolean);
  const listed = new Intl.ListFormat(t.lang === "en" ? "en-AU" : "id", { type: "conjunction" }).format(who as string[]);
  const names = without > 0 ? [...(await listWithoutPhone(getDb(), viewer, t)).map((p) => p.label), ...people.admin.without.map((p) => p.name)] : [];
  return (
    <PartPage here="notifications" title={noticesTitle(notices, t)}>
      <div data-enter="each" className={styles.page}>
        <div className={styles.about}>
          <div className={styles.intro}>
            <p>
              {t("Aplikasi mengirim pesan sendiri: laporan menunggu, disetujui, dikembalikan, dan pengingat.", "The app sends these messages by itself: a report is waiting, approved or sent back, and reminders.")}{" "}
              {sending ? t("Sampai ke HP", "They reach the phones of") : t("Kalau menyala, sampai ke HP", "When on, they reach the phones of")} <strong>{told.people}</strong>{t(" tanpa mereka minta.", ", without anyone asking.")}
            </p>
            <p>
              {sending
                ? t("Kalau dimatikan, pesan hanya dicatat. Kode kata sandi lewat WhatsApp juga berhenti.", "When turned off, messages are only recorded. Password codes by WhatsApp stop too.")
                : t("Selama mati, semua pesan di bawah hanya dicatat dan tidak dikirim belakangan. Kode kata sandi lewat WhatsApp juga tidak keluar.", "While off, every message below is only recorded and not sent later. Password codes by WhatsApp do not go out either.")}
            </p>
          </div>
          <SendingButton on={sending} bot={settings.botOn} told={told} />
        </div>
        {sending && !hasAppUrl() && (
          <Warning title={t("Alamat situs belum diatur", "The address of this site is not set")} tone="danger">
            {t("Tautan di pesan belum bisa dibuat, jadi pesan hanya dicatat. Isi APP_URL di server.", "Links in messages cannot be made yet, so messages are only recorded. Set APP_URL on the server.")}
          </Warning>
        )}
        {sending && locked && (
          <Warning title={t("Sistem sedang dikunci", "The system is locked")}>
            <p>
              {t("Selama dikunci, pesan tentang laporan berhenti. Pesan tentang kata sandi tetap dikirim.", "While it is locked, messages about reports stop. Those about passwords still go out.")}{" "}
              <Link className={styles.link} href={routes.admin.settings}>
                {t("Lihat Pengaturan", "See Settings")}
              </Link>
            </p>
          </Warning>
        )}
        {without > 0 && (
          <Warning tone="danger" title={t(`${without} akun belum punya nomor HP`, `${plural(without, "account")} without a phone number`)}>
            <p>
              {t(`${listed} tidak dapat pesan apa pun.`, `No messages reach ${listed}.`)}{" "}
              <Link className={styles.link} href={ki + wakil + penerobos > 0 ? routes.admin.accountsWithoutPhone : routes.admin.accounts}>
                {t("Isi nomornya", "Fill in the numbers")}
              </Link>
            </p>
            <details className={styles.names}>
              <summary>{t("Siapa saja", "Who they are")}</summary>
              <p>{names.join(", ")}</p>
            </details>
          </Warning>
        )}
        <NoticeList sending={sending} on={on} people={people} examples={examples} />
      </div>
    </PartPage>
  );
}
