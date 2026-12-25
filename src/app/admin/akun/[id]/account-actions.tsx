"use client";

import { useActionState } from "react";
import { OneCredential } from "@/components/admin/credentials";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { resetPasswordAction, setActiveAction } from "../actions";

export function ResetPassword({ id, name }: { id: number; name: string }) {
  return (
    <Sheet
      title="Atur ulang kata sandi?"
      description={`${name} langsung keluar dari semua perangkat dan masuk lagi dengan kata sandi baru.`}
      trigger={
        <Button tone="outline" icon="key">
          Atur ulang kata sandi
        </Button>
      }
    >
      <ResetForm id={id} />
    </Sheet>
  );
}

/** Inside the sheet, so closing it also drops the password from the page. */
function ResetForm({ id }: { id: number }) {
  const [state, action] = useActionState(resetPasswordAction.bind(null, id), { error: null, made: null });
  const [made] = state.made ?? [];
  if (made) {
    return (
      <div className={styles.stack}>
        <OneCredential account={made} />
        <SheetClose>
          <Button tone="quiet">Selesai</Button>
        </SheetClose>
      </div>
    );
  }
  return (
    <form action={action} className={styles.actions}>
      {state.error && (
        <Warning title="Belum diganti" tone="danger">
          {state.error}
        </Warning>
      )}
      <SubmitButton pendingLabel="Sedang membuat">Buat kata sandi baru</SubmitButton>
      <SheetClose>
        <Button tone="quiet">Batal</Button>
      </SheetClose>
    </form>
  );
}

export function DeactivateAccount({ id, name, username }: { id: number; name: string; username: string }) {
  return (
    <Sheet
      title={`Nonaktifkan akun ${name}?`}
      description={`Orangnya langsung keluar dan tidak bisa masuk lagi. ${username} bisa dipakai penggantinya. Namanya tetap ada di riwayat.`}
      trigger={
        <Button tone="quiet" icon="user-x">
          Nonaktifkan akun
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={setActiveAction.bind(null, id, false)} submit="Nonaktifkan" pending="Sedang menonaktifkan" />
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
