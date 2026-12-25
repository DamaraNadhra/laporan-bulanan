import clsx from "clsx";
import { Icon } from "@/components/ui/icons";
import type { StepState } from "@/lib/report/board";
import styles from "./step-mark.module.css";

/** One step of a report: finished, missing, waiting, or not reached. Say the same in words beside it. */
export function StepMark({ state, small = false }: { state: StepState; small?: boolean }) {
  return (
    <span className={clsx(styles.mark, styles[state], small && styles.small)} aria-hidden>
      {state === "done" && <Icon name="check" size={small ? 14 : 24} strokeWidth={small ? 3 : 2.4} />}
      {state === "waiting" && <Icon name="clock" size={small ? 14 : 22} />}
    </span>
  );
}
