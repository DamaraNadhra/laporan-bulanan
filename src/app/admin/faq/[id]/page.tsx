import type { Metadata } from "next";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getFaq } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { hideFaqAction, updateFaqAction } from "../actions";
import { FaqFields } from "../faq-fields";
import { DeleteFaq } from "./delete-faq";

export const metadata: Metadata = { title: "Ubah tanya jawab" };

export default async function OneFaqPage({ params }: PageProps<"/admin/faq/[id]">) {
  const viewer = await requireAdmin();
  const db = getDb();
  const f = await orNotFound(getFaq(db, viewer, Number((await params).id)));
  return (
    <AppShell
      left="Tanya jawab"
      back={routes.admin.faq}
      account={await getAccount(db, viewer)}
      title={f.hidden ? "Sedang disembunyikan" : "Tampil untuk semua orang"}
      lead={f.hidden ? "Hanya admin yang melihat tanya jawab ini." : "Perubahan langsung terlihat setelah disimpan."}
    >
      <div data-enter="each" className={styles.groups}>
        <ActionForm action={updateFaqAction.bind(null, f.id)} submit="Simpan perubahan">
          <FaqFields question={f.question} answer={f.answer} />
        </ActionForm>
        <div className={styles.actions}>
          <ActionForm
            action={hideFaqAction.bind(null, f.id, !f.hidden)}
            submit={f.hidden ? "Tampilkan lagi" : "Sembunyikan dulu"}
            saved={f.hidden ? "Sekarang disembunyikan" : "Sekarang tampil lagi"}
            icon={f.hidden ? "eye" : "eye-off"}
            tone="outline"
          />
          <DeleteFaq id={f.id} question={f.question} />
        </div>
      </div>
    </AppShell>
  );
}
