import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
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

export const generateMetadata = titled(both("Daftarkan akun", "Add an account"));

/** `?kelompok=sydney-1&role=ki` fills in the first two fields, and `?desa=desa-timur` picks a desa. */
export default async function NewAccountPage({ searchParams }: PageProps<"/admin/accounts/new">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const { kelompok: slug, desa: desaSlug, role: asked } = await searchParams;
  const db = getDb();
  const kelompok = await listKelompok(db, viewer);
  const desas = await listDesa(db, viewer);
  const chosenDesa = desas.find((d) => d.slug === desaSlug);
  const chosen = kelompok.find((k) => k.slug === slug);
  const role = userRole.enumValues.find((r) => r === asked) ?? "";
  return (
    <AppShell
      left={t("Akun", "Accounts")}
      back={chosen ? routes.admin.oneKelompok(chosen.slug) : chosenDesa ? routes.admin.oneDesa(chosenDesa.slug) : routes.admin.accounts}
      account={await getAccount(db, viewer)}
      title={t("Akun baru untuk siapa?", "Who is the new account for?")}
      lead={t("User ID dan kata sandinya dibuatkan. Anda tinggal mengirimnya ke orangnya.", "The user ID and password are made for you. You only have to send them to the person.")}
    >
      <NewAccountForm
        // A new form when the address changes, so the fields follow it.
        key={`${slug}-${desaSlug}-${asked}`}
        kelompok={kelompok.map(({ id, slug, name }) => ({ id, slug, name }))}
        desas={desas.map(({ id, slug, name }) => ({ id, slug, name }))}
        usernames={(await listAccounts(db, viewer)).map((a) => a.username)}
        initial={{ place: chosen ? String(chosen.id) : chosenDesa ? `desa-${chosenDesa.id}` : "", role, name: "", phone: "" }}
      />
    </AppShell>
  );
}
