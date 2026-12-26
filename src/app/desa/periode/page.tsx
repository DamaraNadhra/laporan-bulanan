import type { Metadata } from "next";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodChoices } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { enterDesa } from "../load";

export const metadata: Metadata = { title: "Pilih periode laporan desa" };

/** The way to a desa report over several months. */
export default async function DesaPeriodsPage({ searchParams }: PageProps<"/desa/periode">) {
  const { viewer, desa, chosen } = await enterDesa(searchParams, routes.desaPeriods);
  const choice = await desaPeriodChoice(new Date(), chosen);
  return (
    <AppShell
      left="Beranda"
      back={routes.home}
      right={desa.name}
      account={await getAccount(getDb(), viewer)}
      title="Pilih periode laporan desa"
      lead="Beberapa bulan dari semua kelompok digabung jadi satu laporan, dari laporan yang sudah disetujui KI."
    >
      {choice.months.length > 0 ? <PeriodChoices choice={choice} /> : <p>Belum ada bulan yang dibuka.</p>}
    </AppShell>
  );
}
