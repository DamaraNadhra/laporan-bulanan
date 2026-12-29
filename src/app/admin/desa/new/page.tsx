import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { TextField } from "@/components/ui/field";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createDesaAction } from "../actions";

export const generateMetadata = titled(both("Tambah desa", "Add a desa"));

export default async function NewDesaPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  return (
    <AppShell
      left={t("Kelompok", "Kelompok")}
      back={routes.admin.kelompok}
      account={await getAccount(getDb(), viewer)}
      title={t("Apa nama desanya?", "What is the desa called?")}
      lead={t("Setiap desa hanya melihat kelompoknya sendiri. Setelah ini tambahkan kelompok dan akunnya.", "Every desa only sees its own kelompok. After this, add its kelompok and accounts.")}
    >
      <ActionForm action={createDesaAction} submit={t("Tambah desa", "Add a desa")}>
        <TextField
          label={t("Nama desa", "Name of the desa")}
          name="name"
          hint={t("Namanya juga dipakai di user ID. Desa Barat menjadi ku-desa-barat.", "The name is also used in user IDs. Desa Barat becomes ku-desa-barat.")}
          maxLength={40}
          autoComplete="off"
          required
        />
      </ActionForm>
    </AppShell>
  );
}
