"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { Icon } from "./icons";
import { Spinner } from "./spinner";
import button from "./button.module.css";
import styles from "./pdf-link.module.css";

/** Making a PDF takes a second or two, and the browser does not say when a download starts. */
const BUSY_MS = 5000;

/** Downloads a PDF. A plain link, so it also works where scripts may not save files. */
export function PdfLink({ href, children = "Unduh PDF" }: { href: string; children?: string }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setBusy(false), BUSY_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <a
      href={href}
      className={clsx(button.button, button.ondark, styles.link)}
      aria-disabled={busy || undefined}
      onClick={(event) => (busy ? event.preventDefault() : setBusy(true))}
    >
      {busy ? <Spinner /> : <Icon name="download" />}
      <span aria-live="polite">{busy ? "Menyiapkan PDF" : children}</span>
    </a>
  );
}
