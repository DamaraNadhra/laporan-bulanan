"use client";

import { useActionState } from "react";
import { PasswordField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { logInAction } from "./actions";
import styles from "./masuk.module.css";

export function LoginForm() {
  const [state, action] = useActionState(logInAction, { login: "", error: null });
  return (
    <form action={action} className={styles.form}>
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
      <p className={styles.help}>Lupa kata sandi? Minta admin mengaturnya ulang.</p>
    </form>
  );
}
