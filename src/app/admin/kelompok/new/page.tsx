import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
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

export const generateMetadata = titled(both("Tambah kelompok", "Add a kelompok"));

/** `?desa=desa-timur` picks the desa. */
export default async function NewKelompokPage({ searchParams }: PageProps<"/admin/kelompok/new">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const { desa: slug } = await searchParams;
  const desas = await listDesa(getDb(), viewer);
  // The name of the desa comes first, then its kelompok.
  if (!desas.length) redirect(routes.admin.newDesa);
  return (
    <AppShell
      left={t("Kelompok", "Kelompok")}
      back={routes.admin.kelompok}
      account={await getAccount(getDb(), viewer)}
      title={t("Apa nama kelompoknya?", "What is the kelompok called?")}
      lead={t("Setelah ini Anda bisa langsung membuatkan akunnya.", "After this you can create its accounts.")}
    >
      <ActionForm action={createKelompokAction} submit={t("Tambah kelompok", "Add a kelompok")}>
        <KelompokFields desas={desas} desaId={desas.find((d) => d.slug === slug)?.id} nameHint={t("Namanya juga dipakai di user ID. Sydney 1 menjadi penerobos-sydney1-a.", "The name is also used in user IDs. Sydney 1 becomes penerobos-sydney1-a.")} />
      </ActionForm>
    </AppShell>
  );
}
