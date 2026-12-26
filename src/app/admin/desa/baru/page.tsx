import type { Metadata } from "next";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { TextField } from "@/components/ui/field";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createDesaAction } from "../actions";

export const metadata: Metadata = { title: "Tambah desa" };

export default async function NewDesaPage() {
  const viewer = await requireAdmin();
  return (
    <AppShell
      left="Kelompok"
      back={routes.admin.kelompok}
      account={await getAccount(getDb(), viewer)}
      title="Apa nama desanya?"
      lead="Setiap desa hanya melihat kelompoknya sendiri. Setelah ini tambahkan kelompok dan akunnya."
    >
      <ActionForm action={createDesaAction} submit="Tambah desa">
        <TextField
          label="Nama desa"
          name="name"
          hint="Namanya juga dipakai di user ID. Desa Barat menjadi ku-desa-barat."
          maxLength={40}
          autoComplete="off"
          required
        />
      </ActionForm>
    </AppShell>
  );
}
