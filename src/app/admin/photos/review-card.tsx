"use client";

import type { Text } from "@/lib/language";
import { useT } from "#use-t";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import { reviewPhotoAction } from "./actions";
import styles from "./photos.module.css";

/** A held photo stays blurred until admin chooses to look. */
export function ReviewCard({ id, title, detail, reason, held }: { id: number; title: string; detail: string; reason: string | null; held: boolean }) {
  const t = useT();
  const [shown, setShown] = useState(!held);
  const [error, setError] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const decide = (accept: boolean) => start(async () => setError(await reviewPhotoAction(id, accept)));
  return (
    <li className={styles.card}>
      <div className={styles.picture}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={routes.photo(id, !held)} alt={t(`Foto dari ${title}`, `Photo from ${title}`)} data-blurred={!shown || undefined} />
        {!shown && (
          <button type="button" className={styles.reveal} onClick={() => setShown(true)}>
            <Icon name="eye" />
            {t("Lihat foto", "See the photo")}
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
          {t(error)}
        </p>
      )}
      {held ? (
        <div className={styles.choice}>
          <Button tone="outline" disabled={pending} onClick={() => decide(false)}>
            {t("Tolak", "Refuse")}
          </Button>
          <Button disabled={pending} onClick={() => decide(true)}>
            {t("Terima", "Accept")}
          </Button>
        </div>
      ) : (
        <Button tone="quiet" disabled={pending} onClick={() => decide(false)}>
          {t("Hapus foto", "Delete photo")}
        </Button>
      )}
    </li>
  );
}
