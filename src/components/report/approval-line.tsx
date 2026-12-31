import { useT } from "#use-t";
import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import type { ApprovalLine } from "@/lib/data/wakil";
import { ROLE_LABEL } from "@/lib/labels";
import styles from "./approval-line.module.css";

/** This many fit beside each other on a desktop. */
const IN_A_ROW = 4;

/** Who approves the report, in order, and who has it now. `since` is when it was passed on. */
export function ApprovalSteps({ line, since, children }: { line: ApprovalLine; since: string | null; children?: ReactNode }) {
  const t = useT();
  const { ki, wakil, current, next } = line;
  const at = wakil.findIndex((p) => p.id === current?.id);
  const steps = [
    ...ki.map((p) => ({ ...p, role: ROLE_LABEL.ki, here: !current, may: true, note: current ? t("Tetap bisa menyetujui", "Can still approve it") : t("Laporan sekarang di sini", "Has the report now") })),
    ...wakil.map((p, i) => {
      const here = i === at;
      const note = here
        ? t(`Laporan sekarang di sini${since ? `, sejak ${since}` : ""}`, `Has the report now${since ? `, since ${since}` : ""}`)
        : i < at
          ? t("Sudah diteruskan ke berikutnya", "Passed on to the next")
          : p.id === next?.id
            ? t("Giliran berikutnya", "Next in line")
            : null;
      return { ...p, role: ROLE_LABEL.wakil_ki, here, may: false, note };
    }),
  ];
  return (
    <section className={styles.line}>
      <h2 className={styles.heading}>{t("Siapa yang menyetujui", "Who approves it")}</h2>
      <ol className={clsx(styles.steps, steps.length <= IN_A_ROW && styles.across)}>
        {steps.map((s) => (
          <li key={s.id} className={clsx(styles.step, s.here && styles.here, s.may && styles.may)} aria-current={s.here ? "step" : undefined}>
            <span className={styles.mark}>{s.here ? <Icon name="clock" size={17} /> : s.may && <Icon name="stamp" size={15} />}</span>
            <span className={styles.who}>
              <strong>{s.name}</strong>
              <span>
                {t(s.role)}
                {s.note && `. ${s.note}`}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {children && <div className={styles.action}>{children}</div>}
    </section>
  );
}
