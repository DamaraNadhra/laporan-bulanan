import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../../access";
import { createKelompokAction } from "../actions";
import { KelompokFields } from "../kelompok-fields";

export const metadata: Metadata = { title: "Tambah kelompok" };

/** `?desa=desa-timur` picks the desa. */
export default async function NewKelompokPage({ searchParams }: PageProps<"/admin/kelompok/baru">) {
  const viewer = await requireAdmin();
  const { desa: slug } = await searchParams;
  const desas = await listDesa(getDb(), viewer);
  // The name of the desa comes first, then its kelompok.
  if (!desas.length) redirect(routes.admin.newDesa);
  return (
    <AppShell
      left="Kelompok"
      back={routes.admin.kelompok}
      account={await getAccount(getDb(), viewer)}
      title="Apa nama kelompoknya?"
      lead="Setelah ini Anda bisa langsung membuatkan akunnya."
    >
      <ActionForm action={createKelompokAction} submit="Tambah kelompok">
        <KelompokFields desas={desas} desaId={desas.find((d) => d.slug === slug)?.id} nameHint="Namanya juga dipakai di user ID. Sydney 1 menjadi penerobos-sydney-1." />
      </ActionForm>
    </AppShell>
  );
}
