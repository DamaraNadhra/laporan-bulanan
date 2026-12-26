"use client";

import { useActionState } from "react";
import { OneCredential } from "@/components/admin/credentials";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { resetPasswordAction, setActiveAction, setBlockedAction } from "../actions";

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

export function BlockAccount({ id, name }: { id: number; name: string }) {
  return (
    <Sheet
      title={`Blokir ${name}?`}
      description="Orangnya langsung keluar dan tidak bisa masuk sampai blokirnya dibuka. User ID dan kata sandinya tetap."
      trigger={
        <Button tone="outline" icon="ban">
          Blokir akun
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={setBlockedAction.bind(null, id, true)} submit="Blokir" pending="Sedang memblokir" />
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}

/** For someone who has left. Blocking is for someone who may come back. */
export function RemoveAccount({ id, name, username }: { id: number; name: string; username: string }) {
  return (
    <Sheet
      title={`Keluarkan ${name}?`}
      description={`Untuk orang yang sudah tidak bertugas. Akunnya tidak bisa dipakai masuk, dan ${username} bisa dipakai penggantinya. Namanya tetap ada di riwayat.`}
      trigger={
        <Button tone="quiet" icon="user-x">
          Keluarkan akun
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={setActiveAction.bind(null, id, false)} submit="Keluarkan" pending="Sedang mengeluarkan" />
        <SheetClose>
          <Button tone="quiet">Batal</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
