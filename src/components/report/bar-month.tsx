import { useT } from "#use-t";
import { shortMonthLabel } from "@/lib/report/range";
import { monthLabel, type Month } from "@/lib/time";
import styles from "./month-picker.module.css";

/** A month in the green bar. On a phone its short name, so it fits beside the kelompok and the two buttons. */
export function BarMonth({ month }: { month: Month }) {
  const t = useT();
  return (
    <>
      <span className={styles.long}>{monthLabel(month, t)}</span>
      <span className={styles.short}>{shortMonthLabel(month, t)}</span>
    </>
  );
}
