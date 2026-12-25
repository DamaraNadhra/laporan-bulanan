import { Row, Rows } from "@/components/ui/rows";
import type { ReportView } from "@/lib/data/reports";
import { STATE_LABEL } from "@/lib/labels";
import { routes } from "@/lib/routes";

/** One line per kelompok with where its report stands, leading to admin's page for that report. */
export function ReportRows({ reports }: { reports: ReportView[] }) {
  return (
    <Rows>
      {reports.map((r) => (
        <Row
          key={r.kelompok.id}
          href={routes.admin.report(r.kelompok.slug, r.period.key)}
          name={r.kelompok.name}
          detail={`${r.late && r.state !== "closed" ? "Terlambat. " : ""}${STATE_LABEL[r.state]}`}
          alert={r.late || !r.progress.complete}
          end={`${r.progress.done}/${r.progress.total}`}
        />
      ))}
    </Rows>
  );
}
