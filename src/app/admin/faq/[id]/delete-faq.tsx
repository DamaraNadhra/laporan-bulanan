"use client";

import { useT } from "#use-t";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { deleteFaqAction } from "../actions";

export function DeleteFaq({ id, question }: { id: number; question: string }) {
  const t = useT();
  return (
    <Sheet
      title={t("Hapus tanya jawab ini?", "Delete this question?")}
      description={t(`“${question}” hilang untuk semua orang dan tidak bisa dikembalikan. Kalau hanya sementara, sembunyikan saja.`, `“${question}” disappears for everyone and cannot be brought back. If it is only for a while, hide it instead.`)}
      trigger={
        <Button tone="quiet" icon="trash">
          {t("Hapus", "Delete")}
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={deleteFaqAction.bind(null, id)} submit={t("Hapus tanya jawab", "Delete question")} pending={t("Sedang menghapus", "Deleting")} />
        <SheetClose>
          <Button tone="quiet">{t("Batal", "Cancel")}</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
