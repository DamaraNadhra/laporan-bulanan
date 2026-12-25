import clsx from "clsx";
import { Fragment } from "react";
import type { Progress } from "@/lib/report/progress";
import { Icon } from "./icons";
import styles from "./progress-dots.module.css";

/** The six items as dots with "3/6 selesai". For the green ground. */
export function ProgressDots({ progress }: { progress: Progress }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.dots} aria-hidden>
        {progress.items.map((item, i) => (
          <Fragment key={item.key}>
            {i > 0 && <span className={styles.line} />}
            <span className={clsx(styles.dot, !item.done && styles.todo)}>
              {item.done && <Icon name="check" size={16} strokeWidth={3} />}
            </span>
          </Fragment>
        ))}
      </div>
      <strong className={styles.count}>
        {progress.done}/{progress.total} selesai
      </strong>
    </div>
  );
}
