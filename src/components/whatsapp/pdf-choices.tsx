"use client";

import clsx from "clsx";
import { useState, useTransition } from "react";
import button from "@/components/ui/button.module.css";
import { Notice } from "@/components/ui/notice";
import { PdfLink } from "@/components/ui/pdf-link";
import { Spinner } from "@/components/ui/spinner";
import { Warning } from "@/components/ui/warning";
import { WhatsAppMark } from "@/components/ui/whatsapp-mark";
import type { OwnResult } from "@/lib/whatsapp/own";
import styles from "./pdf-choices.module.css";

/** The two ways to get a PDF: download it, or have it sent to one's own registered number. Without `send`, while the system is locked, only the download. */
export function PdfChoices({ href, send }: { href: string; send?: () => Promise<OwnResult> }) {
  const [result, setResult] = useState<OwnResult | null>(null);
  const [pending, start] = useTransition();
  if (!send) return <PdfLink href={href} />;
  const run = () =>
    start(async () => {
      setResult(null);
      setResult(await send().catch(() => ({ ok: false, title: "Belum berhasil", text: "Sambungan terputus. Cek internet, lalu coba lagi." })));
    });
  return (
    <div className={styles.choices}>
      <PdfLink href={href} />
      <button type="button" className={clsx(button.button, styles.send)} onClick={run} disabled={pending} aria-busy={pending}>
        {pending ? <Spinner /> : <WhatsAppMark />}
        {pending ? "Sedang mengirim" : "Kirim ke WhatsApp saya"}
      </button>
      {result && (
        <div className={styles.result}>{result.ok ? <Notice title={result.title}>{result.text}</Notice> : <Warning title={result.title}>{result.text}</Warning>}</div>
      )}
    </div>
  );
}
