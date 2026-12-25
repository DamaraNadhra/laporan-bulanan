import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { PasteForm } from "./paste-form";

export const metadata: Metadata = { title: "Tambah banyak akun" };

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
      <PasteForm kelompok={(await listKelompok(db, viewer)).map((k) => k.name)} />
    </AppShell>
  );
}
