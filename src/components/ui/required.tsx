import { useT } from "#use-t";
import clsx from "clsx";
import styles from "./required.module.css";

/**
 * The red asterisk behind the label of a field that must be filled in. The field itself tells a screen reader; `spoken`
 * is for the ones that may not: a list to pick from, a group of choices and a file.
 */
export function RequiredMark({ spoken = false }: { spoken?: boolean }) {
  const t = useT();
  return (
    <span className={clsx(styles.mark, styles.behind)} {...(spoken ? { role: "img", "aria-label": t("wajib diisi", "required") } : { "aria-hidden": true })}>
      *
    </span>
  );
}

export function OptionalMark() {
  const t = useT();
  return <span className={styles.optional}> {t("(boleh dikosongkan)", "(may be left empty)")}</span>;
}

/** What the asterisk means, for the start of a form. */
export function RequiredText() {
  const t = useT();
  return (
    <>
      <span className={styles.mark}>*</span> {t("wajib diisi", "required")}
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
