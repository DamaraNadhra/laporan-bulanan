import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "./button";
import { DrawnCheck } from "./drawn-check";
import { Icon } from "./icons";
import { Spinner } from "./spinner";
import styles from "./status-button.module.css";

export type ButtonState = "idle" | "pending" | "done";

/** One of the things the button can say. They lie on top of each other, so the button keeps its size. */
function Face({ at, now, children }: { at: ButtonState; now: ButtonState; children: ReactNode }) {
  return (
    <span className={styles.face} data-on={at === now || undefined} data-at={at} aria-hidden={at !== now}>
      {children}
    </span>
  );
}

/**
 * A button that shows how its work is going. `done` is only for what the server has confirmed.
 * It cannot be pressed again until it is back to `idle`.
 */
export function StatusButton({
  state,
  pendingLabel,
  doneLabel,
  icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { state: ButtonState; pendingLabel: string; doneLabel?: string }) {
  return (
    <Button className={clsx(styles.button, className)} data-state={state} disabled={state !== "idle"} aria-busy={state === "pending"} {...props}>
      <Face at="idle" now={state}>
        {icon && <Icon name={icon} />}
        {children}
      </Face>
      <Face at="pending" now={state}>
        {icon === "send" ? (
          <span className={styles.plane}>
            <Icon name="send" />
          </span>
        ) : (
          <Spinner />
        )}
        {pendingLabel}
      </Face>
      {doneLabel && (
        <Face at="done" now={state}>
          <DrawnCheck on={state === "done"} />
          {doneLabel}
        </Face>
      )}
    </Button>
  );
}
