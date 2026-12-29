"use client";

import { both } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import { useState, useTransition } from "react";
import button from "@/components/ui/button.module.css";
import { Notice } from "@/components/ui/notice";
import { PdfLink } from "@/components/ui/pdf-link";
import { Spinner } from "@/components/ui/spinner";
import { Warning } from "@/components/ui/warning";
import { WhatsAppMark } from "@/components/ui/whatsapp-mark";
import type { SendResult } from "@/lib/whatsapp/send-own";
import styles from "./pdf-choices.module.css";

/** The two ways to get a PDF: download it, or have it sent to one's own registered number. Without `send`, while the system is locked, only the download. */
export function PdfChoices({ href, send }: { href: string; send?: () => Promise<SendResult> }) {
  const t = useT();
  const [result, setResult] = useState<SendResult | null>(null);
  const [pending, start] = useTransition();
  if (!send) return <PdfLink href={href} />;
  const run = () =>
    start(async () => {
      setResult(null);
      setResult(await send().catch(() => ({ ok: false, title: both("Belum berhasil", "That did not work"), text: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") })));
    });
  return (
    <div className={styles.choices}>
      <PdfLink href={href} />
      <button type="button" className={clsx(button.button, styles.send)} onClick={run} disabled={pending} aria-busy={pending}>
        {pending ? <Spinner /> : <WhatsAppMark />}
        {pending ? t("Sedang mengirim", "Sending") : t("Kirim ke WhatsApp saya", "Send to my WhatsApp")}
      </button>
      {result && (
        <div className={styles.result}>{result.ok ? <Notice title={t(result.title)}>{t(result.text)}</Notice> : <Warning title={t(result.title)}>{t(result.text)}</Warning>}</div>
      )}
    </div>
  );
}
