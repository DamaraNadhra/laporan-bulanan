"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { reviewPhotoAction } from "./actions";
import styles from "./foto.module.css";

/** A held photo stays blurred until admin chooses to look. */
export function ReviewCard({ id, title, detail, reason, held }: { id: number; title: string; detail: string; reason: string | null; held: boolean }) {
  const [shown, setShown] = useState(!held);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (accept: boolean) => start(async () => setError(await reviewPhotoAction(id, accept)));
  return (
    <li className={styles.card}>
      <div className={styles.picture}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/foto/${id}${held ? "" : "?kecil=1"}`} alt={`Foto dari ${title}`} data-blurred={!shown || undefined} />
        {!shown && (
          <button type="button" className={styles.reveal} onClick={() => setShown(true)}>
            <Icon name="eye" />
            Lihat foto
          </button>
        )}
      </div>
      <div className={styles.text}>
        <strong>{title}</strong>
        <span>{detail}</span>
        {reason && <span className={styles.reason}>{reason}</span>}
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {held ? (
        <div className={styles.choice}>
          <Button tone="outline" disabled={pending} onClick={() => decide(false)}>
            Tolak
          </Button>
          <Button disabled={pending} onClick={() => decide(true)}>
            Terima
          </Button>
        </div>
      ) : (
        <Button tone="quiet" disabled={pending} onClick={() => decide(false)}>
          Hapus foto
        </Button>
      )}
    </li>
  );
}
