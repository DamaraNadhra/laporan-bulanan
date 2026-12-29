"use client";

import { Drawer } from "@base-ui/react/drawer";
import { useT } from "#use-t";
import clsx from "clsx";
import type { ReactElement, ReactNode } from "react";
import { Icon } from "./icons";
import styles from "./sheet.module.css";

/**
 * Slides up from the bottom on a phone and can be swiped away; a centred dialog on desktop.
 * Pass `trigger` to open it from a button, or `open` and `onOpenChange` to control it yourself.
 */
export function Sheet({
  title,
  description,
  trigger,
  open,
  onOpenChange,
  onClosed,
  beside = false,
  children,
}: {
  title: string;
  description?: string;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** When it has left the screen. */
  onClosed?: () => void;
  /** On a desktop: a panel over the full height at the right, so the page stays in sight, with a button to close it. */
  beside?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <Drawer.Root open={open} onOpenChange={(next) => onOpenChange?.(next)} onOpenChangeComplete={(next) => !next && onClosed?.()}>
      {trigger && <Drawer.Trigger render={trigger} />}
      <Drawer.Portal>
        <Drawer.Backdrop className={styles.backdrop} />
        <Drawer.Viewport className={clsx(styles.viewport, beside && styles.beside)}>
          <Drawer.Popup className={styles.sheet}>
            <div className={styles.handle} aria-hidden />
            {beside && (
              <Drawer.Close className={styles.close} aria-label={t("Tutup", "Close")}>
                <Icon name="x" size={22} />
              </Drawer.Close>
            )}
            <Drawer.Title className={styles.title}>{title}</Drawer.Title>
            {description && <Drawer.Description className={styles.description}>{description}</Drawer.Description>}
            <div className={styles.body}>{children}</div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Closes the sheet it is in, for "Batal". */
export function SheetClose({ children }: { children: ReactElement }) {
  return <Drawer.Close render={children} />;
}
