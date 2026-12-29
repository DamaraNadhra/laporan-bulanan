import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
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

export const generateMetadata = titled(both("Pilih periode laporan", "Choose a period for the report"));

/** The way to a report over several months. */
export default async function PeriodsPage({ params }: PageProps<"/laporan/[kelompok]/periode">) {
  const t = await getT();
  const { kelompok: slug } = await params;
  const viewer = await requireViewer({ returnTo: routes.periods(slug) });
  const now = new Date();
  const kelompok = await orNotFound(getKelompok(getDb(), viewer, { slug }));
  const all = await listKelompokReports(getDb(), viewer, kelompok.id, now);
  return (
    <AppShell
      left={t("Beranda", "Home")}
      back={routes.home}
      right={<span className="phone-only">{kelompok.name}</span>}
      account={await getAccount(getDb(), viewer)}
      title={t("Pilih periode laporan", "Choose a period for the report")}
      lead={t("Beberapa bulan digabung jadi satu laporan, dari laporan yang sudah disetujui KI.", "Several months together in one report, made from reports the KI has approved.")}
    >
      {all.length > 0 ? <PeriodChoices choice={periodChoice(slug, all, now)} /> : <p>{t("Belum ada bulan yang dibuka.", "No month is open yet.")}</p>}
    </AppShell>
  );
}
