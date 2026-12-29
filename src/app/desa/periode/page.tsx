import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodChoices } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { enterDesa } from "../load";

export const generateMetadata = titled(both("Pilih periode laporan desa", "Choose a period for the desa report"));

/** The way to a desa report over several months. */
export default async function DesaPeriodsPage({ searchParams }: PageProps<"/desa/periode">) {
  const t = await getT();
  const { viewer, desa, chosen } = await enterDesa(searchParams, routes.desaPeriods);
  const choice = await desaPeriodChoice(new Date(), chosen);
  return (
    <AppShell
      left={t("Beranda", "Home")}
      back={routes.home}
      right={<span className="phone-only">{desa.name}</span>}
      account={await getAccount(getDb(), viewer)}
      title={t("Pilih periode laporan desa", "Choose a period for the desa report")}
      lead={t("Beberapa bulan dari semua kelompok digabung jadi satu laporan, dari laporan yang sudah disetujui KI.", "Several months of every kelompok together in one report, made from reports the KI has approved.")}
    >
      {choice.months.length > 0 ? <PeriodChoices choice={choice} /> : <p>{t("Belum ada bulan yang dibuka.", "No month is open yet.")}</p>}
    </AppShell>
  );
}
