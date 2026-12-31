import Link from "next/link";
import { getT, titled } from "@/lib/language/server";
import { both, plural } from "@/lib/language";
import { AppShell } from "@/components/ui/app-shell";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { getNoticeSettings } from "@/lib/data/notices";
import { defaultDeadline } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { SYDNEY, wallClock } from "@/lib/time";
import { exampleMessages } from "@/lib/whatsapp/examples";
import { SWITCHES } from "@/lib/whatsapp/switches";
import { requireAdmin } from "../../access";
import { NoticeList } from "./notice-list";
import { AUDIENCE } from "./steps";
import { SendingSwitch } from "./sending-switch";
import styles from "./notifications.module.css";

export const generateMetadata = titled(both("Notifikasi", "Notifications"));

export default async function NoticesPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const { locked, ...notices } = await getNoticeSettings(db, viewer);
  const { sending, on, people } = notices;
  const month = wallClock(new Date(), SYDNEY);
  const examples = exampleMessages(month, defaultDeadline(month, await getSettings(db)));
  const count = SWITCHES.filter((name) => on[name]).length;
  const [ki, wakil, penerobos, admin] = [people.ki.without.length, people.wakil_ki.without.length, people.penerobos.without.length, people.admin.without.length];
  const without = ki + wakil + penerobos + admin;
  const who = [ki && `${ki} ${t(AUDIENCE.ki)}`, wakil && `${wakil} ${t(AUDIENCE.wakil_ki)}`, penerobos && `${penerobos} penerobos`, admin && `${admin} admin`].filter(Boolean);
  const listed = new Intl.ListFormat(t.lang === "en" ? "en-AU" : "id", { type: "conjunction" }).format(who as string[]);
  return (
    <AppShell
      left={t("Pengaturan", "Settings")}
      back={routes.admin.settings}
      account={await getAccount(db, viewer)}
      wide
      title={
        !sending
          ? t("Tidak ada pesan yang dikirim", "No messages are sent")
          : count === SWITCHES.length
            ? t(`Semua ${count} pesan menyala`, `All ${count} messages are on`)
            : t(`${count} dari ${SWITCHES.length} pesan menyala`, `${count} of ${SWITCHES.length} messages are on`)
      }
      lead={t("Pilih pesan WhatsApp mana yang dikirim, dan kepada siapa.", "Choose which WhatsApp messages go out, and to whom.")}
      aside={
        <div className={styles.master}>
          <SendingSwitch on={sending} />
        </div>
      }
    >
      <div data-enter="each" className={styles.page}>
        {!sending && (
          <Warning title={t("Pengiriman WhatsApp sedang mati", "Sending by WhatsApp is off")}>
            <p>{t("Semua pesan di bawah hanya dicatat, juga yang sakelarnya menyala. Pilihannya tetap tersimpan.", "Every message below is only recorded, also those that are switched on. Your choices are kept.")}</p>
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
              <Link className={styles.link} href={ki + penerobos > 0 ? routes.admin.accountsWithoutPhone : routes.admin.accounts}>
                {t("Isi nomornya", "Fill in the numbers")}
              </Link>
            </p>
          </Warning>
        )}
        <NoticeList {...notices} examples={examples} />
      </div>
    </AppShell>
  );
}
