import { useT } from "#use-t";
import { Row, Rows } from "@/components/ui/rows";
import type { ReportView } from "@/lib/data/reports";
import type { Desa } from "@/lib/db/schema";
import { STATE_LABEL } from "@/lib/labels";
import { routes } from "@/lib/routes";
import styles from "./admin.module.css";

/** One line per kelompok with where its report stands, leading to admin's page for that report. Under the name of its desa once there are several. */
export function ReportRows({ reports, desas }: { reports: ReportView[]; desas: Desa[] }) {
  const filled = desas.filter((d) => reports.some((r) => r.kelompok.desaId === d.id));
  if (filled.length < 2) return <Lines reports={reports} />;
  return (
    <div className={styles.parts}>
      {filled.map((d) => (
        <section key={d.id}>
          <h3 className={styles.part}>{d.name}</h3>
          <Lines reports={reports.filter((r) => r.kelompok.desaId === d.id)} />
        </section>
      ))}
    </div>
  );
}

function Lines({ reports }: { reports: ReportView[] }) {
  const t = useT();
  return (
    <Rows>
      {reports.map((r) => (
        <Row
          key={r.kelompok.id}
          href={routes.admin.report(r.kelompok.slug, r.period.key)}
          name={r.kelompok.name}
          detail={`${r.late && r.state !== "closed" ? t("Terlambat. ", "Late. ") : ""}${t(STATE_LABEL[r.state])}`}
          alert={r.late || !r.progress.complete}
          end={`${r.progress.done}/${r.progress.total}`}
        />
      ))}
    </Rows>
  );
}
