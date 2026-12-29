"use client";

import { both, type Text } from "@/lib/language";
import { useT } from "#use-t";
import { useState, useTransition } from "react";
import styles from "@/components/admin/admin.module.css";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import { NOT_SENT } from "@/lib/form-state";
import { setSendingAction } from "./actions";

/** Asks before switching, and closes once it is done. What it asks stays the same while it is open. */
export function SendingSwitch({ on }: { on: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [turnOn, setTurnOn] = useState(!on);
  const [error, setError] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const result = await setSendingAction(turnOn, NOT_SENT).catch(() => ({ error: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") }));
      setError(result.error);
      if (!result.error) setOpen(false);
    });
  return (
    <Sheet
      title={turnOn ? t("Nyalakan pengiriman WhatsApp?", "Turn on sending by WhatsApp?") : t("Matikan pengiriman WhatsApp?", "Turn off sending by WhatsApp?")}
      description={
        turnOn
          ? t("Mulai sekarang pesan benar-benar dikirim ke penerobos dan KI. Pastikan nomor HP di akun sudah benar.", "From now on messages really go to the penerobos and the KI. Make sure the phone numbers in the accounts are right.")
          : t("Mulai sekarang pesan hanya dicatat.", "From now on messages are only recorded.")
      }
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setTurnOn(!on);
        setError(null);
      }}
      trigger={<Button tone="outline">{on ? t("Matikan", "Turn off") : t("Nyalakan", "Turn on")}</Button>}
    >
      <div className={styles.actions}>
        {error && (
          <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
            {t(error)}
          </Warning>
        )}
        <Button onClick={save} disabled={pending} aria-busy={pending}>
          {pending ? t("Sedang menyimpan", "Saving") : turnOn ? t("Nyalakan pengiriman", "Turn on sending") : t("Matikan pengiriman", "Turn off sending")}
        </Button>
        <SheetClose>
          <Button tone="quiet">{t("Batal", "Cancel")}</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
