import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodChoices } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getDesa } from "@/lib/data/desa";
import { getDb } from "@/lib/db/client";
import { canViewDesa } from "@/lib/permissions";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Pilih periode laporan desa" };

/** The way to a desa report over several months. */
export default async function DesaPeriodsPage() {
  const viewer = await requireViewer({ returnTo: routes.desaPeriods() });
  if (!canViewDesa(viewer)) notFound();
  const choice = await desaPeriodChoice(new Date());
  return (
    <AppShell
      left="Beranda"
      back={routes.home}
      right={(await getDesa(getDb(), viewer)).name}
      account={await getAccount(getDb(), viewer)}
      title="Pilih periode laporan desa"
      lead="Beberapa bulan dari semua kelompok digabung jadi satu laporan, dari laporan yang sudah disetujui KI."
    >
      {choice.months.length > 0 ? <PeriodChoices choice={choice} /> : <p>Belum ada bulan yang dibuka.</p>}
    </AppShell>
  );
}
