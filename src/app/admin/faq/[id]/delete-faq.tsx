"use client";

import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { deleteFaqAction } from "../actions";

export function DeleteFaq({ id, question }: { id: number; question: string }) {
  return (
    <Sheet
      title="Hapus tanya jawab ini?"
      description={`“${question}” hilang untuk semua orang dan tidak bisa dikembalikan. Kalau hanya sementara, sembunyikan saja.`}
      trigger={
        <Button tone="quiet" icon="trash">
          Hapus
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={deleteFaqAction.bind(null, id)} submit="Hapus tanya jawab" pending="Sedang menghapus" />
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
