"use client";

import { useT } from "#use-t";
import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM, routes } from "@/lib/routes";
import { changePasswordAction, skipPasswordAction } from "./actions";
import styles from "./change-password.module.css";

export function PasswordForm({ canSkip, minLength, returnTo }: { canSkip: boolean; minLength: number; returnTo: string | null }) {
  const t = useT();
  const [state, action] = useActionState(changePasswordAction, { error: null, done: false });
  if (state.done) {
    return (
      <div className={styles.form}>
        <p role="status">{t("Kata sandi sudah diganti. Perangkat lain yang masih masuk dengan akun ini sudah dikeluarkan.", "Your password has been changed. Other devices that were logged in with this account have been logged out.")}</p>
        <ButtonLink href={routes.home}>{t("Kembali ke beranda", "Back to home")}</ButtonLink>
      </div>
    );
  }
  const keepReturn = returnTo && <input type="hidden" name={RETURN_PARAM} value={returnTo} />;
  return (
    <div className={styles.form}>
      <form action={action} className={styles.form}>
        {keepReturn}
        <RequiredNote />
        <PasswordField label={t("Kata sandi sekarang", "Current password")} name="current" autoComplete="current-password" required />
        <PasswordField
          label={t("Kata sandi baru", "New password")}
          name="next"
          hint={t(`Minimal ${minLength} karakter.`, `At least ${minLength} characters.`)}
          minLength={minLength}
          autoComplete="new-password"
          required
        />
        <PasswordField label={t("Ulangi kata sandi baru", "Repeat the new password")} name="repeat" autoComplete="new-password" required />
        {state.error && (
          <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
            {t(state.error)}
          </Warning>
        )}
        <SubmitButton pendingLabel={t("Sedang menyimpan", "Saving")}>{t("Simpan kata sandi", "Save password")}</SubmitButton>
      </form>
      {canSkip && (
        <form action={skipPasswordAction}>
          {keepReturn}
          <SubmitButton tone="quiet" pendingLabel={t("Sebentar", "One moment")}>
            {t("Nanti saja", "Not now")}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
