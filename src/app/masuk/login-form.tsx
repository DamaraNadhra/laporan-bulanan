"use client";

import Link from "next/link";
import { useActionState } from "react";
import { PasswordField, TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM, routes, withReturn } from "@/lib/routes";
import { logInAction } from "./actions";
import styles from "./masuk.module.css";

export function LoginForm({ returnTo }: { returnTo: string | null }) {
  const [state, action] = useActionState(logInAction, { login: "", error: null });
  return (
    <form action={action} className={styles.form}>
      {returnTo && <input type="hidden" name={RETURN_PARAM} value={returnTo} />}
      <RequiredNote />
      <TextField
        label="User ID atau nomor HP"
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
      <PasswordField label="Kata sandi" name="password" autoComplete="current-password" enterKeyHint="go" required />
      {state.error && (
        <Warning title="Belum bisa masuk" tone="danger">
          {state.error}
        </Warning>
      )}
      <SubmitButton pendingLabel="Sedang masuk">Masuk</SubmitButton>
      <Link className={styles.forgot} href={withReturn(routes.forgotPassword, returnTo)}>
        Lupa kata sandi?
      </Link>
    </form>
  );
}
