"use client";

import { useT } from "#use-t";
import { useActionState, useEffect } from "react";
import { OneCredential } from "@/components/admin/credentials";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { resetPasswordAction, setActiveAction, setBlockedAction } from "../actions";

export function ResetPassword({ id, name }: { id: number; name: string }) {
  const t = useT();
  return (
    <Sheet
      title={t("Atur ulang kata sandi?", "Reset the password?")}
      description={t(`${name} langsung keluar dari semua perangkat dan masuk lagi dengan kata sandi baru.`, `${name} is logged out of every device at once and logs in again with the new password.`)}
      trigger={
        <Button tone="outline" icon="key">
          {t("Atur ulang kata sandi", "Reset password")}
        </Button>
      }
    >
      <ResetForm id={id} />
    </Sheet>
  );
}

/** Inside the sheet, so closing it also drops the password from the page. */
function ResetForm({ id }: { id: number }) {
  const t = useT();
  const [state, action] = useActionState(resetPasswordAction.bind(null, id), { error: null, made: null });
  const [made] = state.made ?? [];
  if (made) {
    return (
      <div className={styles.stack}>
        <OneCredential account={made} />
        <SheetClose>
          <Button tone="quiet">{t("Selesai", "Done")}</Button>
        </SheetClose>
      </div>
    );
  }
  return (
    <form action={action} className={styles.actions}>
      {state.error && (
        <Warning title={t("Belum diganti", "Not changed")} tone="danger">
          {t(state.error)}
        </Warning>
      )}
      <SubmitButton pendingLabel={t("Sedang membuat", "Creating")}>{t("Buat kata sandi baru", "Create a new password")}</SubmitButton>
      <SheetClose>
        <Button tone="quiet">{t("Batal", "Cancel")}</Button>
      </SheetClose>
    </form>
  );
}

export function BlockAccount({ id, name }: { id: number; name: string }) {
  const t = useT();
  return (
    <Sheet
      title={t(`Blokir ${name}?`, `Block ${name}?`)}
      description={t("Orangnya langsung keluar dan tidak bisa masuk sampai blokirnya dibuka. User ID dan kata sandinya tetap.", "This person is logged out at once and cannot log in until you unblock them. The user ID and password stay the same.")}
      trigger={
        <Button tone="outline" icon="ban">
          {t("Blokir akun", "Block account")}
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={setBlockedAction.bind(null, id, true)} submit={t("Blokir", "Block")} pending={t("Sedang memblokir", "Blocking")} />
        <SheetClose>
          <Button tone="quiet">{t("Batal", "Cancel")}</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}

/**
 * On a desktop the panel goes back to its top when someone was blocked: that is where it says so. Elsewhere nothing
 * in `main` scrolls, so nothing moves.
 */
export function PanelTop() {
  useEffect(() => {
    for (const part of document.querySelectorAll("main, main > *")) part.scrollTo(0, 0);
  }, []);
  return null;
}

/** For someone who has left. Blocking is for someone who may come back. */
export function RemoveAccount({ id, name, username }: { id: number; name: string; username: string }) {
  const t = useT();
  return (
    <Sheet
      title={t(`Keluarkan ${name}?`, `Remove ${name}?`)}
      description={t(`Untuk orang yang sudah tidak bertugas. Akunnya tidak bisa dipakai masuk, dan ${username} bisa dipakai penggantinya. Namanya tetap ada di riwayat.`, `For someone who has left the job. The account can no longer be used to log in, and the next person can use ${username}. The name stays in the history.`)}
      trigger={
        <Button tone="quiet" icon="user-x">
          {t("Keluarkan akun", "Remove account")}
        </Button>
      }
    >
      <div className={styles.actions}>
        <ActionForm action={setActiveAction.bind(null, id, false)} submit={t("Keluarkan", "Remove")} pending={t("Sedang mengeluarkan", "Removing")} />
        <SheetClose>
          <Button tone="quiet">{t("Batal", "Cancel")}</Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
