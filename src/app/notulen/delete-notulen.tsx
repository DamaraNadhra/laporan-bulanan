"use client";

import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { deleteNotulenAction } from "./actions";
import styles from "./notulen.module.css";

export function DeleteNotulen({ id, title }: { id: number; title: string }) {
  return (
    <Sheet
      title="Hapus notulen ini?"
      description={`${title} hilang untuk semua orang dan tidak bisa dikembalikan.`}
      trigger={<IconButton icon="trash" label={`Hapus ${title}`} />}
    >
      <div className={styles.actions}>
        <ActionForm action={deleteNotulenAction.bind(null, id)} submit="Hapus notulen" pending="Sedang menghapus" />
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
