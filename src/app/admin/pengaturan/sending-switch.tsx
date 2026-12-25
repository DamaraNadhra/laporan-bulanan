"use client";

import { useState, useTransition } from "react";
import styles from "@/components/admin/admin.module.css";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import { NOT_SENT } from "@/lib/form-state";
import { setSendingAction } from "./actions";

/** Asks before switching, and closes once it is done. What it asks stays the same while it is open. */
export function SendingSwitch({ on }: { on: boolean }) {
  const [open, setOpen] = useState(false);
  const [turnOn, setTurnOn] = useState(!on);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const result = await setSendingAction(turnOn, NOT_SENT).catch(() => ({ error: "Sambungan terputus. Cek internet, lalu coba lagi." }));
      setError(result.error);
      if (!result.error) setOpen(false);
    });
  return (
    <Sheet
      title={turnOn ? "Nyalakan pengiriman WhatsApp?" : "Matikan pengiriman WhatsApp?"}
      description={
        turnOn
          ? "Mulai sekarang pesan benar-benar dikirim ke penerobos dan KI. Pastikan nomor HP di akun sudah benar."
          : "Mulai sekarang pesan hanya dicatat."
      }
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setTurnOn(!on);
        setError(null);
      }}
      trigger={<Button tone="outline">{on ? "Matikan" : "Nyalakan"}</Button>}
    >
      <div className={styles.actions}>
        {error && (
          <Warning title="Belum tersimpan" tone="danger">
            {error}
          </Warning>
        )}
        <Button onClick={save} disabled={pending} aria-busy={pending}>
          {pending ? "Sedang menyimpan" : turnOn ? "Nyalakan pengiriman" : "Matikan pengiriman"}
        </Button>
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
