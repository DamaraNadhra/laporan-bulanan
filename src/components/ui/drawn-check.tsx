import styles from "./drawn-check.module.css";

/** A check mark that draws itself when it appears, or when `on` turns true. Wait with `--delay`. `still` is one that was there before. */
export function DrawnCheck({ size = 22, strokeWidth = 2.6, on = true, still = false }: { size?: number; strokeWidth?: number; on?: boolean; still?: boolean }) {
  return (
    <svg className={styles.check} data-on={on || undefined} data-still={still || undefined} viewBox="0 0 24 24" width={size} height={size} strokeWidth={strokeWidth} aria-hidden>
      <path d="M4.5 12.5l5 5L20 6.5" pathLength={1} />
    </svg>
  );
}
