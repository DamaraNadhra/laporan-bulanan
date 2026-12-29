import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getFaq, inEnglish } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { hideFaqAction, updateFaqAction } from "../actions";
import { FaqFields } from "../faq-fields";
import { DeleteFaq } from "./delete-faq";

export const generateMetadata = titled(both("Ubah tanya jawab", "Change question"));

export default async function OneFaqPage({ params }: PageProps<"/admin/faq/[id]">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const f = await orNotFound(getFaq(db, viewer, Number((await params).id)));
  return (
    <AppShell
      left={t("Tanya jawab", "Questions")}
      back={routes.admin.faq}
      account={await getAccount(db, viewer)}
      title={f.hidden ? t("Sedang disembunyikan", "Hidden for now") : t("Tampil untuk semua orang", "Shown to everyone")}
      lead={f.hidden ? t("Hanya admin yang melihat tanya jawab ini.", "Only admin sees this question.") : t("Perubahan langsung terlihat setelah disimpan.", "Changes are visible as soon as you save.")}
    >
      <div data-enter="each" className={styles.groups}>
        <ActionForm action={updateFaqAction.bind(null, f.id)} submit={t("Simpan perubahan", "Save changes")}>
          <FaqFields text={f} english={inEnglish(f)} />
        </ActionForm>
        <div className={styles.actions}>
          <ActionForm
            action={hideFaqAction.bind(null, f.id, !f.hidden)}
            submit={f.hidden ? t("Tampilkan lagi", "Show again") : t("Sembunyikan dulu", "Hide for now")}
            saved={f.hidden ? t("Sekarang disembunyikan", "Hidden now") : t("Sekarang tampil lagi", "Shown again now")}
            icon={f.hidden ? "eye" : "eye-off"}
            tone="outline"
          />
          <DeleteFaq id={f.id} question={f.question} />
        </div>
      </div>
    </AppShell>
  );
}
