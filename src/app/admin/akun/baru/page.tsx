import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { listAccounts } from "@/lib/data/accounts";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { userRole } from "@/lib/db/schema";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { NewAccountForm } from "./new-account-form";

export const metadata: Metadata = { title: "Daftarkan akun" };

/** `?kelompok=sydney-1&peran=ki` fills in the first two fields, and `?desa=desa-timur` picks a desa. */
export default async function NewAccountPage({ searchParams }: PageProps<"/admin/akun/baru">) {
  const viewer = await requireAdmin();
  const { kelompok: slug, desa: desaSlug, peran } = await searchParams;
  const db = getDb();
  const kelompok = await listKelompok(db, viewer);
  const desas = await listDesa(db, viewer);
  const chosenDesa = desas.find((d) => d.slug === desaSlug);
  const chosen = kelompok.find((k) => k.slug === slug);
  const role = userRole.enumValues.find((r) => r === peran) ?? "";
  return (
    <AppShell
      left="Akun"
      back={chosen ? routes.admin.oneKelompok(chosen.slug) : chosenDesa ? routes.admin.oneDesa(chosenDesa.slug) : routes.admin.accounts}
      account={await getAccount(db, viewer)}
      title="Akun baru untuk siapa?"
      lead="User ID dan kata sandinya dibuatkan. Anda tinggal mengirimnya ke orangnya."
    >
      <NewAccountForm
        // A new form when the address changes, so the fields follow it.
        key={`${slug}-${desaSlug}-${peran}`}
        kelompok={kelompok.map(({ id, slug, name }) => ({ id, slug, name }))}
        desas={desas.map(({ id, slug, name }) => ({ id, slug, name }))}
        usernames={(await listAccounts(db, viewer)).map((a) => a.username)}
        initial={{ place: chosen ? String(chosen.id) : chosenDesa ? `desa-${chosenDesa.id}` : "", role, name: "", phone: "" }}
      />
    </AppShell>
  );
}
