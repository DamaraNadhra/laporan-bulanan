"use client";

import { both, type Text } from "@/lib/language";
import { useT } from "#use-t";
import { useState, useTransition } from "react";
import styles from "@/components/admin/admin.module.css";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import { setSendingAction } from "./actions";

/**
 * Above all the switches below it. A button and not a switch, because it asks first: turning it on really sends, to this
 * many people. What it asks stays the same while it is open.
 */
export function SendingButton({ on, bot, told }: { on: boolean; bot: boolean; told: { total: number; people: string; who: string } }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState({ turnOn: !on, bot, told });
  const [error, setError] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const result = await setSendingAction(asked.turnOn).catch(() => ({ error: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") }));
      setError(result.error);
      if (!result.error) setOpen(false);
    });
  const ask = () => {
    setAsked({ turnOn: !on, bot, told });
    setError(null);
    setOpen(true);
  };
  const turnOn = t("Nyalakan notifikasi", "Turn on notifications");
  const turnOff = t("Matikan notifikasi", "Turn off notifications");
  const { total, people, who } = asked.told;
  return (
    <>
      <Button tone="outline" onClick={ask}>
        {on ? turnOff : turnOn}
      </Button>
      <Sheet
        title={asked.turnOn ? (total ? t(`Nyalakan notifikasi untuk ${people}?`, `Turn on notifications for ${people}?`) : `${turnOn}?`) : `${turnOff}?`}
        description={
          asked.turnOn
            ? `${total ? t(`Mulai sekarang pesan benar-benar sampai ke HP ${who}. Pastikan nomor di akun sudah benar.`, `From now on messages really reach the phones of ${who}. Make sure the numbers in the accounts are right.`) : t("Belum ada yang menerima pesan sendiri. Kode kata sandi dan PDF yang diminta mulai dikirim.", "Nobody gets messages by themselves yet. Password codes and PDFs that people ask for start going out.")}${asked.bot ? "" : t(" Bot tidak ikut menyala.", " The bot stays off.")}`
            : `${t("Mulai sekarang semua pesan hanya dicatat, juga kode kata sandi baru.", "From now on every message is only recorded, codes for a new password too.")}${asked.bot ? t(" Bot tetap menyala.", " The bot stays on.") : ""}`
        }
        open={open}
        onOpenChange={setOpen}
      >
        <div className={styles.actions}>
          {error && (
            <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
              {t(error)}
            </Warning>
          )}
          <Button onClick={save} disabled={pending} aria-busy={pending}>
            {pending ? t("Sedang menyimpan", "Saving") : asked.turnOn ? turnOn : turnOff}
          </Button>
          <SheetClose>
            <Button tone="quiet">{t("Batal", "Cancel")}</Button>
          </SheetClose>
        </div>
      </Sheet>
    </>
  );
}
