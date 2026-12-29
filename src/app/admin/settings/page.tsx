import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { SWITCHES, switchKey } from "@/lib/whatsapp/switches";
import { requireAdmin } from "../access";
import { setLockedAction } from "./actions";
import { PatternForm } from "./pattern-form";

export const generateMetadata = titled(both("Pengaturan", "Settings"));

export default async function SettingsPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const settings = await getSettings(db);
  const on = SWITCHES.filter((name) => settings[switchKey(name)]).length;
  return (
    <AppShell
      left={t("Pengaturan", "Settings")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={t("Aturan untuk semua kelompok", "Rules for every kelompok")}
      lead={t("Batas kirim dan bulan pertama diatur di halaman Bulan.", "The deadlines and the first month are set on the Months page.")}
    >
      <div data-enter="each" className={styles.groups}>
        <section>
          <h2 className={styles.heading}>{t("Kunci sistem:", "System lock:")} {settings.systemLocked ? t("terkunci", "locked") : t("terbuka", "unlocked")}</h2>
          <p className={styles.intro}>
            {settings.systemLocked
              ? t(`Selain admin, semua orang hanya bisa melihat laporan dan PDF. Pesan WhatsApp juga berhenti.${settings.systemLockReason ? ` Alasan yang mereka baca: ${settings.systemLockReason}` : ""}`, `Everyone but admin can only look at reports and PDFs. WhatsApp messages stop too.${settings.systemLockReason ? ` The reason they read: ${settings.systemLockReason}` : ""}`)
              : t("Menghentikan semua pengisian, pengiriman, persetujuan, dan unggahan selain oleh admin. Laporan dan PDF tetap bisa dilihat.", "Stops all filling in, sending, approving and uploading by anyone but admin. Reports and PDFs can still be seen.")}
          </p>
          <div className={styles.actions}>
            {settings.systemLocked ? (
              <ActionForm
                key="open"
                action={setLockedAction.bind(null, false)}
                submit={t("Buka kunci sistem", "Unlock the system")}
                pending={t("Sedang membuka kunci", "Unlocking")}
                icon="lock-open"
              />
            ) : (
              <Sheet
                key="lock"
                title={t("Kunci sistem sekarang?", "Lock the system now?")}
                description={t("Langsung berlaku untuk semua orang selain admin. Pengingat WhatsApp berhenti, tapi batas kirim tetap berjalan.", "It applies to everyone but admin at once. WhatsApp reminders stop, but the deadlines keep running.")}
                trigger={
                  <Button tone="outline" icon="lock">
                    {t("Kunci sistem", "Lock the system")}
                  </Button>
                }
              >
                <div className={styles.actions}>
                  <ActionForm action={setLockedAction.bind(null, true)} submit={t("Kunci sekarang", "Lock now")} pending={t("Sedang mengunci", "Locking")}>
                    <TextField label={t("Alasan", "Reason")} optional name="reason" hint={t("Dibaca semua orang.", "Everyone can read it.")} maxLength={200} autoComplete="off" />
                  </ActionForm>
                  <SheetClose>
                    <Button tone="quiet">{t("Batal", "Cancel")}</Button>
                  </SheetClose>
                </div>
              </Sheet>
            )}
          </div>
        </section>
        <section>
          <h2 className={styles.heading}>{t("Kata sandi awal", "First password")}</h2>
          <PatternForm pattern={settings.defaultPasswordPattern ?? ""} />
        </section>
        <section>
          <h2 className={styles.heading}>
            {t("Notifikasi WhatsApp:", "WhatsApp notifications:")} {settings.whatsappSending ? t("menyala", "on") : t("mati", "off")}
          </h2>
          <p className={styles.intro}>
            {settings.whatsappSending
              ? t(`${on} dari ${SWITCHES.length} macam pesan dikirim ke nomor HP di akun.`, `${on} of ${SWITCHES.length} kinds of message go to the phone numbers in the accounts.`)
              : t("Pesan hanya dicatat, tidak ada yang dikirim. Pesan yang tercatat tidak dikirim belakangan.", "Messages are only recorded and none is sent. Recorded messages are not sent later.")}
          </p>
          <div className={styles.actions}>
            <ButtonLink tone="outline" href={routes.admin.notices}>
              {t("Atur notifikasi", "Set notifications")}
            </ButtonLink>
            <ButtonLink tone="quiet" href={routes.admin.whatsapp}>
              {t("Nomor pengirim dan catatan pesan", "Sending number and message log")}
            </ButtonLink>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
