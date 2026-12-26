import type { Metadata } from "next";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createFaqAction } from "../actions";
import { FaqFields } from "../faq-fields";

export const metadata: Metadata = { title: "Tambah tanya jawab" };

export default async function NewFaqPage() {
  const viewer = await requireAdmin();
  return (
    <AppShell
      left="Tanya jawab"
      back={routes.admin.faq}
      account={await getAccount(getDb(), viewer)}
      title="Apa yang sering ditanyakan?"
      lead="Langsung bisa dibaca semua orang, di urutan paling bawah."
    >
      <ActionForm action={createFaqAction} submit="Tambah tanya jawab">
        <FaqFields />
      </ActionForm>
    </AppShell>
  );
}
