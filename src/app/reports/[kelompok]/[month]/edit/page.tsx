import { getT, titled } from "@/lib/language/server";
import { monthLabel } from "@/lib/time";
import { both } from "@/lib/language";
import { redirect } from "next/navigation";
import { FillWizard } from "@/components/report/fill/wizard";
import { earlierReports } from "@/lib/report/compare";
import { requireViewer } from "@/lib/auth/current";
import { getReport, listKelompokReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { offers, reportLead } from "@/lib/report/overview";
import { routes } from "@/lib/routes";
import { lockFor } from "@/lib/settings";
import { orNotFound, refFromPath } from "../load";

export const generateMetadata = titled(both("Isi laporan", "Fill in the report"));

/** The form, for those who fill in this kelompok's report. Everyone else, and a report that is not open, goes to the report page. */
export default async function FillPage({ params }: PageProps<"/reports/[kelompok]/[month]/edit">) {
  const t = await getT();
  const path = await params;
  const viewer = await requireViewer({ returnTo: routes.report(path.kelompok, path.month) });
  const ref = await orNotFound(refFromPath(viewer, path));
  const report = await orNotFound(getReport(getDb(), viewer, ref));
  const locked = (await lockFor(getDb(), viewer)) !== null;
  if (!offers(report, viewer, locked).fill || !report.figures) redirect(routes.report(path.kelompok, path.month));
  const all = await listKelompokReports(getDb(), viewer, ref.kelompokId);
  return (
    <FillWizard
      name={{ viewerId: viewer.id, kelompok: report.kelompok.slug, month: report.period.key }}
      report={{ figures: report.figures, revision: report.revision, state: report.state }}
      monthLabel={monthLabel(report.period, t)}
      {...earlierReports(report, all, t)}
      whole={{
        title: { state: report.state, period: report.period, progress: report.progress, kelompok: { name: report.kelompok.name } },
        viewer: { level: viewer.level, role: viewer.role },
        lead: reportLead(report, new Date(), t),
      }}
    />
  );
}
