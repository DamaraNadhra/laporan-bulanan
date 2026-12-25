import clsx from "clsx";
import { ButtonLink } from "@/components/ui/button";
import { Icon, ITEM_ICON, type IconName } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import type { ReportView } from "@/lib/data/reports";
import { ITEM_LABEL } from "@/lib/labels";
import { boardStatus, boardSteps, type StepState } from "@/lib/report/board";
import { ITEMS } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { StepMark } from "./step-mark";
import styles from "./status-board.module.css";

const STEPS: { label: string; icon: IconName }[] = [
  ...ITEMS.map((item) => ({ label: ITEM_LABEL[item], icon: ITEM_ICON[item] })),
  { label: "KI", icon: "stamp" },
  { label: "Desa", icon: "inbox" },
];

const LEGEND: { state: StepState; label: string }[] = [
  { state: "done", label: "Selesai" },
  { state: "missing", label: "Belum diisi" },
  { state: "waiting", label: "Sedang ditunggu" },
  { state: "ahead", label: "Belum sampai" },
];

/** Design A's "Papan desa": how far every kelompok is, without any figures. */
export function StatusBoard({ reports, now }: { reports: ReportView[]; now: Date }) {
  if (reports.length === 0) return <p>Belum ada kelompok. Admin bisa menambahkannya.</p>;
  return (
    <section>
      <div className={clsx(styles.row, styles.head)} aria-hidden>
        <span className={styles.who}>Kelompok</span>
        <div className={styles.steps}>
          {STEPS.map((s) => (
            <span key={s.label} className={styles.step}>
              <Icon name={s.icon} />
              <span className={styles.stepName}>{s.label}</span>
            </span>
          ))}
        </div>
      </div>
      <ul>
        {reports.map((r) => (
          <Row key={r.kelompok.id} report={r} now={now} />
        ))}
      </ul>
      <ul className={styles.legend} aria-hidden>
        {LEGEND.map((l) => (
          <li key={l.state}>
            <StepMark state={l.state} small />
            {l.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({ report, now }: { report: ReportView; now: Date }) {
  const { progress, kelompok, period } = report;
  const steps = boardSteps(report);
  const status = boardStatus(report, now);
  // The line runs on up to the last step reached without a gap.
  const reached = steps.findIndex((s) => s !== "done");
  const line = reached === -1 ? steps.length - 1 : steps[reached] === "waiting" ? reached : reached - 1;
  const arrived = report.status === "approved";
  return (
    <li className={styles.row}>
      <div className={styles.who}>
        <strong className={styles.name}>{kelompok.name}</strong>
        <span className={clsx(styles.status, status.missing && styles.missing)}>{status.text}</span>
        {report.late && (
          <span className={styles.late}>
            <Tag tone="belum">Terlambat</Tag>
          </span>
        )}
      </div>
      <div className={styles.steps} aria-hidden>
        <span className={styles.line} />
        {line > 0 && <span className={clsx(styles.line, styles.reached)} style={{ width: `${line * 12.5}%` }} />}
        {steps.map((state, i) => (
          <StepMark key={STEPS[i]?.label} state={state} />
        ))}
      </div>
      <div className={styles.end}>
        <strong className={clsx(styles.count, arrived && styles.countArrived)}>
          {progress.done}/{progress.total}
        </strong>
        {arrived && (
          <ButtonLink tone="outline" icon="file-text" href={routes.sheet(kelompok.slug, period.key)} aria-label={`Buka laporan ${kelompok.name}`}>
            Buka laporan
          </ButtonLink>
        )}
      </div>
    </li>
  );
}
