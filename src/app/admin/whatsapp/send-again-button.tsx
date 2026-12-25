"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { sendAgainAction } from "./actions";
import styles from "./whatsapp.module.css";

/** Asks first when the message may have arrived already. */
export function SendAgainButton({ id, uncertain }: { id: number; uncertain: boolean }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setError(await sendAgainAction(id));
      setAsking(false);
    });
  return (
    <div className={styles.stack}>
      <Button tone="outline" icon="send" disabled={pending} onClick={() => (uncertain ? setAsking(true) : send())}>
        {pending ? "Sedang dijadwalkan" : "Kirim lagi"}
      </Button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {uncertain && (
        <Sheet
          title="Sudah dicek di HP?"
          description="Pesan ini mungkin sudah sampai. Buka WhatsApp di HP yang tersambung, lalu lihat apakah pesannya ada di sana."
          open={asking}
          onOpenChange={setAsking}
        >
          <div className={styles.stack}>
            <Button disabled={pending} onClick={send}>
              Belum ada, kirim lagi
            </Button>
            <SheetClose>
              <Button tone="quiet">Batal</Button>
            </SheetClose>
          </div>
        </Sheet>
      )}
    </div>
  );
}
