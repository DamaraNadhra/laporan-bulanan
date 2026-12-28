import styles from "./spinner.module.css";

/** Something is going on. The words beside it say what. */
export function Spinner() {
  return <span className={styles.spinner} aria-hidden />;
}
