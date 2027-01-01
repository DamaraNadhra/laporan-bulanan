"use client";

import type { Text } from "@/lib/language";
import { useT } from "#use-t";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { sendAgainAction } from "../actions";
import styles from "../whatsapp.module.css";

/** Asks first when the message may have arrived already. */
export function SendAgainButton({ id, uncertain }: { id: number; uncertain: boolean }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setError(await sendAgainAction(id));
      setAsking(false);
    });
  return (
    <div className={styles.stack}>
      <Button tone="outline" icon="send" disabled={pending} onClick={() => (uncertain ? setAsking(true) : send())}>
        {pending ? t("Sedang dijadwalkan", "Scheduling") : t("Kirim lagi", "Send again")}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {t(error)}
        </p>
      )}
      {uncertain && (
        <Sheet
          title={t("Sudah dicek di HP?", "Have you checked the phone?")}
          description={t("Pesan ini mungkin sudah sampai. Buka WhatsApp di HP yang tersambung, lalu lihat apakah pesannya ada di sana.", "This message may have arrived. Open WhatsApp on the connected phone and see whether it is there.")}
          open={asking}
          onOpenChange={setAsking}
        >
          <div className={styles.stack}>
            <Button disabled={pending} onClick={send}>
              {t("Belum ada, kirim lagi", "It is not there, send again")}
            </Button>
            <SheetClose>
              <Button tone="quiet">{t("Batal", "Cancel")}</Button>
            </SheetClose>
          </div>
        </Sheet>
      )}
    </div>
  );
}
