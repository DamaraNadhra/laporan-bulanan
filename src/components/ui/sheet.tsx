"use client";

import { Drawer } from "@base-ui/react/drawer";
import type { ReactElement, ReactNode } from "react";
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
  children,
}: {
  title: string;
  description?: string;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** When it has left the screen. */
  onClosed?: () => void;
  children: ReactNode;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={(next) => onOpenChange?.(next)} onOpenChangeComplete={(next) => !next && onClosed?.()}>
      {trigger && <Drawer.Trigger render={trigger} />}
      <Drawer.Portal>
        <Drawer.Backdrop className={styles.backdrop} />
        <Drawer.Viewport className={styles.viewport}>
          <Drawer.Popup className={styles.sheet}>
            <div className={styles.handle} aria-hidden />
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
