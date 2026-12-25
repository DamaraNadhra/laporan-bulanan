"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import type { Connection } from "@/lib/whatsapp/types";
import { connectAction, disconnectAction } from "./actions";
import styles from "./whatsapp.module.css";

const busy = (state: Connection["state"]) => state === "starting" || state === "scan";

/** Follows the connection while the page is open, and shows the code to scan as long as WhatsApp asks for one. */
export function ConnectionPanel({ initial }: { initial: Connection }) {
  const router = useRouter();
  const [connection, setConnection] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [turn, setTurn] = useState(0);
  const [error, setError] = useState<string | null>(null);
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
        const res = await fetch("/admin/whatsapp/sambungan").catch(() => null);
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

  const run = (action: () => Promise<string | null>) =>
    start(async () => {
      setError(null);
      setError(await action());
      setAsking(false);
    });
  const connect = (
    <Button icon="link" disabled={pending} onClick={() => run(connectAction)}>
      {pending ? "Sedang menyiapkan" : state === "failed" ? "Sambungkan lagi" : "Sambungkan nomor"}
    </Button>
  );

  return (
    <div className={styles.stack}>
      {state === "working" && (
        <>
          <p className={styles.number}>{connection.phone ? `+${connection.phone}` : "Tersambung"}</p>
          <Sheet
            title="Putuskan nomor ini?"
            description="Pesan tidak bisa dikirim sampai ada nomor yang disambungkan lagi."
            open={asking}
            onOpenChange={setAsking}
            trigger={<Button tone="outline">Putuskan</Button>}
          >
            <div className={styles.stack}>
              <Button disabled={pending} onClick={() => run(disconnectAction)}>
                {pending ? "Sedang memutus" : "Putuskan nomor"}
              </Button>
              <SheetClose>
                <Button tone="quiet">Batal</Button>
              </SheetClose>
            </div>
          </Sheet>
        </>
      )}

      {state === "scan" && (
        <>
          <ol className={styles.steps}>
            <li>Di HP yang nomornya dipakai untuk mengirim, buka WhatsApp.</li>
            <li>Buka Perangkat tertaut, lalu Tautkan perangkat.</li>
            <li>Arahkan kamera ke kode ini. Kodenya berganti sendiri.</li>
          </ol>
          {/* A new code every few seconds, straight from our own server. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qr} src={`/admin/whatsapp/qr?${turn}`} width={280} height={280} alt="Kode QR untuk menautkan WhatsApp" />
        </>
      )}

      {state === "starting" && <p className={styles.intro}>Sedang menyiapkan. Kodenya muncul di sini sebentar lagi.</p>}
      {state === "stopped" && (
        <>
          <p className={styles.intro}>Belum ada nomor yang tersambung. Pakai nomor khusus, bukan nomor pribadi.</p>
          {connect}
        </>
      )}
      {state === "failed" && (
        <>
          <Warning title="Sambungan terputus" tone="danger">
            Bisa karena perangkatnya dihapus dari HP, atau kodenya tidak dipindai tepat waktu.
          </Warning>
          {connect}
        </>
      )}
      {state === "passkey" && (
        <Warning title="WhatsApp meminta passkey">Selesaikan dari dasbor WAHA di server. Caranya ada di panduan WhatsApp.</Warning>
      )}
      {state === "unreachable" && (
        <Warning title="Server WhatsApp tidak menjawab" tone="danger">
          Pesan menunggu paling lama sehari sampai tersambung lagi. Periksa kontainer waha di server.
        </Warning>
      )}
      {state === "not_configured" && (
        <p className={styles.intro}>Isi WAHA_URL dan WAHA_API_KEY di server, lalu jalankan ulang. Caranya ada di panduan WhatsApp.</p>
      )}
      {error && (
        <Warning title="Belum berhasil" tone="danger">
          {error}
        </Warning>
      )}
    </div>
  );
}
