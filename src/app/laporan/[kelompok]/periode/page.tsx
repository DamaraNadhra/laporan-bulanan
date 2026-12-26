import type { Metadata } from "next";
import { PeriodChoices } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getKelompok } from "@/lib/data/kelompok";
import { listKelompokReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound } from "../[bulan]/load";
import { periodChoice } from "./choice";

export const metadata: Metadata = { title: "Pilih periode laporan" };

/** The way to a report over several months. */
export default async function PeriodsPage({ params }: PageProps<"/laporan/[kelompok]/periode">) {
  const { kelompok: slug } = await params;
  const viewer = await requireViewer({ returnTo: routes.periods(slug) });
  const now = new Date();
  const kelompok = await orNotFound(getKelompok(getDb(), viewer, { slug }));
  const all = await listKelompokReports(getDb(), viewer, kelompok.id, now);
  return (
    <AppShell
      left="Beranda"
      back={routes.home}
      right={kelompok.name}
      account={await getAccount(getDb(), viewer)}
      title="Pilih periode laporan"
      lead="Beberapa bulan digabung jadi satu laporan, dari laporan yang sudah disetujui KI."
    >
      {all.length > 0 ? <PeriodChoices choice={periodChoice(slug, all, now)} /> : <p>Belum ada bulan yang dibuka.</p>}
    </AppShell>
  );
}
