import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createFaqAction } from "../actions";
import { FaqFields } from "../faq-fields";

export const generateMetadata = titled(both("Tambah tanya jawab", "Add a question"));

export default async function NewFaqPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  return (
    <AppShell
      left={t("Tanya jawab", "Questions")}
      back={routes.admin.faq}
      account={await getAccount(getDb(), viewer)}
      title={t("Apa yang sering ditanyakan?", "What do people often ask?")}
      lead={t("Langsung bisa dibaca semua orang, di urutan paling bawah.", "Everyone can read it at once, at the bottom of the list.")}
    >
      <ActionForm action={createFaqAction} submit={t("Tambah tanya jawab", "Add a question")}>
        <FaqFields />
      </ActionForm>
    </AppShell>
  );
}
