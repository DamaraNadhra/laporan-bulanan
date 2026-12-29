import clsx from "clsx";
import styles from "./required.module.css";

/**
 * The red asterisk behind the label of a field that must be filled in. The field itself tells a screen reader; `spoken`
 * is for the ones that may not: a list to pick from, a group of choices and a file.
 */
export function RequiredMark({ spoken = false }: { spoken?: boolean }) {
  return (
    <span className={clsx(styles.mark, styles.behind)} {...(spoken ? { role: "img", "aria-label": "wajib diisi" } : { "aria-hidden": true })}>
      *
    </span>
  );
}

export function OptionalMark() {
  return <span className={styles.optional}> (boleh dikosongkan)</span>;
}

/** What the asterisk means, for the start of a form. */
export function RequiredText() {
  return (
    <>
      <span className={styles.mark}>*</span> wajib diisi
    </>
  );
}

export function RequiredNote() {
  return (
    <p className={styles.note} data-required-note>
      <RequiredText />
    </p>
  );
}
