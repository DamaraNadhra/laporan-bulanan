import { Suspense } from "react";
import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { SWITCHES, switchKey } from "@/lib/whatsapp/switches";
import { requireAdmin } from "../access";
import { refreshGroupsAction, setLockedAction } from "./actions";
import { BotSwitches, GroupSwitch } from "./bot-switches";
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
        <section>
          <h2 className={styles.heading}>
            {t("Bot WhatsApp:", "WhatsApp bot:")} {settings.botOn ? t("menyala", "on") : t("mati", "off")}
          </h2>
          <p className={styles.intro}>
            {t("Menjawab siapa yang sudah kirim laporan dan statusnya, dan mengirim PDF yang sudah disetujui kepada yang berhak. Isi laporan tidak pernah dijawab. Tidak bergantung pada notifikasi di atas.", "Answers who has sent their report and how far it is, and sends approved PDFs to those who may have them. It never answers what is in a report. It does not depend on the notifications above.")}
          </p>
          {settings.botOn && !process.env.ANTHROPIC_API_KEY && (
            <Warning title={t("Bot belum bisa memahami pertanyaan", "The bot cannot understand questions yet")}>
              <p>{t("Isi ANTHROPIC_API_KEY di server. Selama kosong, setiap pertanyaan dijawab dengan permintaan maaf.", "Set ANTHROPIC_API_KEY on the server. While it is empty, every question is answered with an apology.")}</p>
            </Warning>
          )}
          <BotSwitches on={settings.botOn} inPrivate={settings.botPrivate}>
            <Suspense fallback={<p className={styles.empty}>{t("Mengambil daftar grup", "Getting the list of groups")}</p>}>
              <Groups chosen={settings.botGroups} />
            </Suspense>
          </BotSwitches>
        </section>
      </div>
    </AppShell>
  );
}

/** Apart from the rest of the page, because WhatsApp may take seconds to answer. */
async function Groups({ chosen }: { chosen: string[] }) {
  const t = await getT();
  const groups = await getWhatsApp().groups().catch(() => null);
  return (
    <>
      {!groups && <p className={styles.empty}>{t("Daftar grup belum bisa diambil. Cek dulu apakah nomornya tersambung.", "The list of groups could not be fetched. Check first whether the number is connected.")}</p>}
      {groups?.length === 0 && <p className={styles.empty}>{t("Nomor ini belum ada di grup mana pun. Masukkan ke grup dari HP, lalu perbarui daftarnya.", "This number is not in any group yet. Add it to a group on a phone, then refresh the list.")}</p>}
      {groups?.map((g) => <GroupSwitch key={g.id} id={g.id} name={g.name} on={chosen.includes(g.id)} />)}
      <ActionForm action={refreshGroupsAction} submit={t("Perbarui daftar grup", "Refresh the list of groups")} pending={t("Sedang memperbarui", "Refreshing")} saved={t("Daftar grup sudah diperbarui", "The list of groups is up to date")} tone="outline" />
    </>
  );
}
