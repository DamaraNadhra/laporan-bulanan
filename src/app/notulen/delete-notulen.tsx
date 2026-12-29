"use client";

import { useT } from "#use-t";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { deleteNotulenAction } from "./actions";
import styles from "./notulen.module.css";

export function DeleteNotulen({ id, title }: { id: number; title: string }) {
  const t = useT();
  return (
    <Sheet
      title={t("Hapus notulen ini?", "Delete this notulen?")}
      description={t(`${title} hilang untuk semua orang dan tidak bisa dikembalikan.`, `${title} disappears for everyone and cannot be brought back.`)}
      trigger={<IconButton icon="trash" label={t(`Hapus ${title}`, `Delete ${title}`)} />}
    >
      <div className={styles.actions}>
        <ActionForm action={deleteNotulenAction.bind(null, id)} submit={t("Hapus notulen", "Delete notulen")} pending={t("Sedang menghapus", "Deleting")} />
        <SheetClose>
          <Button tone="quiet">{t("Batal", "Cancel")}</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
