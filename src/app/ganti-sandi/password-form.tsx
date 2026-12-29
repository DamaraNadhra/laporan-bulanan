"use client";

import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM, routes } from "@/lib/routes";
import { changePasswordAction, skipPasswordAction } from "./actions";
import styles from "./ganti-sandi.module.css";

export function PasswordForm({ canSkip, minLength, returnTo }: { canSkip: boolean; minLength: number; returnTo: string | null }) {
  const [state, action] = useActionState(changePasswordAction, { error: null, done: false });
  if (state.done) {
    return (
      <div className={styles.form}>
        <p role="status">Kata sandi sudah diganti. Perangkat lain yang masih masuk dengan akun ini sudah dikeluarkan.</p>
        <ButtonLink href={routes.home}>Kembali ke beranda</ButtonLink>
      </div>
    );
  }
  const keepReturn = returnTo && <input type="hidden" name={RETURN_PARAM} value={returnTo} />;
  return (
    <div className={styles.form}>
      <form action={action} className={styles.form}>
        {keepReturn}
        <RequiredNote />
        <PasswordField label="Kata sandi sekarang" name="current" autoComplete="current-password" required />
        <PasswordField
          label="Kata sandi baru"
          name="next"
          hint={`Minimal ${minLength} karakter.`}
          minLength={minLength}
          autoComplete="new-password"
          required
        />
        <PasswordField label="Ulangi kata sandi baru" name="repeat" autoComplete="new-password" required />
        {state.error && (
          <Warning title="Belum tersimpan" tone="danger">
            {state.error}
          </Warning>
        )}
        <SubmitButton pendingLabel="Sedang menyimpan">Simpan kata sandi</SubmitButton>
      </form>
      {canSkip && (
        <form action={skipPasswordAction}>
          {keepReturn}
          <SubmitButton tone="quiet" pendingLabel="Sebentar">
            Nanti saja
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
