import type { Metadata } from "next";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createKelompokAction } from "../actions";
import { KelompokFields } from "../kelompok-fields";

export const metadata: Metadata = { title: "Tambah kelompok" };

export default async function NewKelompokPage() {
  const viewer = await requireAdmin();
  return (
    <AppShell
      left="Kelompok"
      back={routes.admin.kelompok}
      account={await getAccount(getDb(), viewer)}
      title="Apa nama kelompoknya?"
      lead="Setelah ini Anda bisa langsung membuatkan akunnya."
    >
      <ActionForm action={createKelompokAction} submit="Tambah kelompok">
        <KelompokFields nameHint="Namanya juga dipakai di user ID. Sydney 1 menjadi penerobos-sydney-1." />
      </ActionForm>
    </AppShell>
  );
}
