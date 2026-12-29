"use client";

import { useT } from "#use-t";
import Link from "next/link";
import { useActionState } from "react";
import { PasswordField, TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM, routes, withReturn } from "@/lib/routes";
import { logInAction } from "./actions";
import styles from "./login.module.css";

export function LoginForm({ returnTo }: { returnTo: string | null }) {
  const t = useT();
  const [state, action] = useActionState(logInAction, { login: "", error: null });
  return (
    <form action={action} className={styles.form}>
      {returnTo && <input type="hidden" name={RETURN_PARAM} value={returnTo} />}
      <RequiredNote />
      <TextField
        label={t("User ID atau nomor HP", "User ID or phone number")}
        name="login"
        defaultValue={state.login}
        key={state.login}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        required
      />
      <PasswordField label={t("Kata sandi", "Password")} name="password" autoComplete="current-password" enterKeyHint="go" required />
      {state.error && (
        <Warning title={t("Belum bisa masuk", "Could not log in")} tone="danger">
          {t(state.error)}
        </Warning>
      )}
      <SubmitButton pendingLabel={t("Sedang masuk", "Logging in")}>{t("Masuk", "Log in")}</SubmitButton>
      <Link className={styles.forgot} href={withReturn(routes.forgotPassword, returnTo)}>
        {t("Lupa kata sandi?", "Forgot your password?")}
      </Link>
    </form>
  );
}
