import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { PasteForm } from "./paste-form";

export const generateMetadata = titled(both("Daftarkan banyak akun", "Add several accounts"));

export default async function ManyAccountsPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  return (
    <AppShell
      left={t("Akun", "Accounts")}
      back={routes.admin.accounts}
      account={await getAccount(db, viewer)}
      title={t("Tempel daftarnya di sini", "Paste the list here")}
      lead={t("Salin dari Excel, Google Sheets, atau catatan. Belum ada yang disimpan sebelum Anda memeriksanya.", "Copy it from Excel, Google Sheets or your notes. Nothing is saved until you have checked it.")}
    >
      <PasteForm places={[...(await listKelompok(db, viewer)), ...(await listDesa(db, viewer))].map((p) => p.name)} />
    </AppShell>
  );
}
