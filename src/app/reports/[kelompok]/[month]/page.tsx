import { titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { ReportPage } from "@/components/report/report-page";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getReport, listKelompokReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, refFromPath } from "./load";

export const generateMetadata = titled(both("Laporan", "Report"));

/** The report of one month. The KI's review link leads here too. */
export default async function Page({ params }: PageProps<"/reports/[kelompok]/[month]">) {
  const path = await params;
  const viewer = await requireViewer({ returnTo: routes.report(path.kelompok, path.month) });
  const now = new Date();
  const ref = await orNotFound(refFromPath(viewer, path));
  const report = await orNotFound(getReport(getDb(), viewer, ref, now));
  const all = await listKelompokReports(getDb(), viewer, ref.kelompokId, now);
  return <ReportPage viewer={viewer} account={await getAccount(getDb(), viewer)} report={report} all={all} now={now} />;
}
