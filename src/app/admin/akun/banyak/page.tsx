import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { PasteForm } from "./paste-form";

export const metadata: Metadata = { title: "Daftarkan banyak akun" };

export default async function ManyAccountsPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  return (
    <AppShell
      left="Akun"
      back={routes.admin.accounts}
      account={await getAccount(db, viewer)}
      title="Tempel daftarnya di sini"
      lead="Salin dari Excel, Google Sheets, atau catatan. Belum ada yang disimpan sebelum Anda memeriksanya."
    >
      <PasteForm places={[...(await listKelompok(db, viewer)), ...(await listDesa(db, viewer))].map((p) => p.name)} />
    </AppShell>
  );
}
