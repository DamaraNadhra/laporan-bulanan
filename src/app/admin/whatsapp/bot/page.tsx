import { Suspense } from "react";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Warning } from "@/components/ui/warning";
import { both } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { getOverview } from "../overview";
import { PartPage } from "../parts";
import { botTitle } from "../states";
import { refreshGroupsAction } from "./actions";
import { BotSwitches, GroupSwitch } from "./bot-switches";

export const generateMetadata = titled(both("Bot WhatsApp", "WhatsApp bot"));

export default async function BotPage() {
  const t = await getT();
  const { settings } = await getOverview();
  return (
    <PartPage here="bot" title={botTitle(settings, t)}>
      <div data-enter="each">
        <p className={styles.intro}>
          {t("Menjawab orang yang bertanya: siapa yang sudah kirim, status laporan, dan PDF yang sudah disetujui kepada yang berhak. Isi laporan tidak pernah dijawab. Tidak bergantung pada notifikasi.", "Answers people who ask: who has sent their report, how far one is, and approved PDFs for those who may have them. It never answers what is in a report. It does not depend on the notifications.")}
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
      </div>
    </PartPage>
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
