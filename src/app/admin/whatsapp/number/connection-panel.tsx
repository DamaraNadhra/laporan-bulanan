"use client";

import type { Text } from "@/lib/language";
import { useT } from "#use-t";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import type { Connection } from "@/lib/whatsapp/types";
import { formatPhone } from "@/lib/accounts/phone";
import { connectAction, disconnectAction } from "../actions";
import styles from "../whatsapp.module.css";

const busy = (state: Connection["state"]) => state === "starting" || state === "scan";

/** Follows the connection while the page is open, and shows the code to scan as long as WhatsApp asks for one. */
export function ConnectionPanel({ initial }: { initial: Connection }) {
  const t = useT();
  const router = useRouter();
  const [connection, setConnection] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [turn, setTurn] = useState(0);
  const [error, setError] = useState<Text | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (seen !== initial) {
    setSeen(initial);
    setConnection(initial);
  }

  const { state } = connection;
  useEffect(() => {
    if (state === "not_configured") return;
    const timer = setInterval(
      async () => {
        const res = await fetch("/admin/whatsapp/connection").catch(() => null);
        if (!res?.ok) return;
        const next = (await res.json()) as Connection;
        setConnection(next);
        setTurn((n) => n + 1);
        // The title and the rest of the page say it too.
        if (next.state !== state) router.refresh();
      },
      busy(state) ? 3_000 : 15_000,
    );
    return () => clearInterval(timer);
  }, [state, router]);

  const run = (action: () => Promise<Text | null>) =>
    start(async () => {
      setError(null);
      setError(await action());
      setAsking(false);
    });
  const connect = (
    <Button icon="link" disabled={pending} onClick={() => run(connectAction)}>
      {pending ? t("Sedang menyiapkan", "Getting ready") : state === "failed" ? t("Sambungkan lagi", "Connect again") : t("Sambungkan nomor", "Connect a number")}
    </Button>
  );

  return (
    <div className={styles.stack}>
      {state === "working" && (
        <>
          <p className={styles.number}>{connection.phone ? formatPhone(connection.phone) : t("Tersambung", "Connected")}</p>
          <Sheet
            title={t("Putuskan nomor ini?", "Disconnect this number?")}
            description={t("Notifikasi dan bot berhenti sampai ada nomor yang disambungkan lagi.", "Notifications and the bot stop until a number is connected again.")}
            open={asking}
            onOpenChange={setAsking}
            trigger={<Button tone="outline">{t("Putuskan", "Disconnect")}</Button>}
          >
            <div className={styles.stack}>
              <Button disabled={pending} onClick={() => run(disconnectAction)}>
                {pending ? t("Sedang memutus", "Disconnecting") : t("Putuskan nomor", "Disconnect number")}
              </Button>
              <SheetClose>
                <Button tone="quiet">{t("Batal", "Cancel")}</Button>
              </SheetClose>
            </div>
          </Sheet>
        </>
      )}

      {state === "scan" && (
        <>
          <ol className={styles.steps}>
            <li>{t("Di HP yang nomornya dipakai untuk mengirim, buka WhatsApp.", "On the phone with the sending number, open WhatsApp.")}</li>
            <li>{t("Buka Perangkat tertaut, lalu Tautkan perangkat.", "Open Linked devices, then Link a device.")}</li>
            <li>{t("Arahkan kamera ke kode ini. Kodenya berganti sendiri.", "Point the camera at this code. It changes by itself.")}</li>
          </ol>
          {/* A new code every few seconds, straight from our own server. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qr} src={`/admin/whatsapp/qr?${turn}`} width={280} height={280} alt={t("Kode QR untuk menautkan WhatsApp", "QR code to link WhatsApp")} />
        </>
      )}

      {state === "starting" && <p className={styles.intro}>{t("Sedang menyiapkan. Kodenya muncul di sini sebentar lagi.", "Getting ready. The code appears here in a moment.")}</p>}
      {state === "stopped" && (
        <>
          <p className={styles.intro}>{t("Pakai nomor khusus, bukan nomor pribadi.", "Use a separate number, not a personal one.")}</p>
          {connect}
        </>
      )}
      {state === "failed" && (
        <>
          <Warning title={t("Sambungan terputus", "The connection dropped")} tone="danger">
            {t("Bisa karena perangkatnya dihapus dari HP, atau kodenya tidak dipindai tepat waktu.", "The device may have been removed on the phone, or the code was not scanned in time.")}
          </Warning>
          {connect}
        </>
      )}
      {state === "passkey" && (
        <Warning title={t("WhatsApp meminta passkey", "WhatsApp asks for a passkey")}>{t("Selesaikan dari dasbor WAHA di server. Caranya ada di panduan WhatsApp.", "Finish this in the WAHA dashboard on the server. The WhatsApp guide explains how.")}</Warning>
      )}
      {state === "unreachable" && (
        <Warning title={t("Server WhatsApp tidak menjawab", "The WhatsApp server does not answer")} tone="danger">
          {t("Pesan menunggu paling lama sehari sampai tersambung lagi. Periksa kontainer waha di server.", "Messages wait for up to a day until it is connected again. Check the waha container on the server.")}
        </Warning>
      )}
      {state === "not_configured" && (
        <p className={styles.intro}>{t("Isi WAHA_URL dan WAHA_API_KEY di server, lalu jalankan ulang. Caranya ada di panduan WhatsApp.", "Set WAHA_URL and WAHA_API_KEY on the server, then restart it. The WhatsApp guide explains how.")}</p>
      )}
      {error && (
        <Warning title={t("Belum berhasil", "That did not work")} tone="danger">
          {t(error)}
        </Warning>
      )}
    </div>
  );
}
