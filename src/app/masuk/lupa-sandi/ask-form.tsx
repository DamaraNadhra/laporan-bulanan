"use client";

import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import styles from "../masuk.module.css";
import { askAction } from "./actions";

export function AskForm({ backToLogin }: { backToLogin: string }) {
  const [state, action] = useActionState(askAction, { login: "", error: null, answers: 0 });
  return (
    <form action={action} onSubmit={() => heading("forward")} className={styles.form}>
      <p>Kode 6 angka dikirim ke WhatsApp nomor HP yang terdaftar di akun Anda.</p>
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
        enterKeyHint="send"
        required
      />
      {state.error && (
        <Warning title={state.error.title} tone="danger">
          {state.error.text}
        </Warning>
      )}
      <SubmitButton pendingLabel="Sedang meminta kode">Kirim kode</SubmitButton>
      <ButtonLink tone="quiet" href={backToLogin} data-nav="back">
        Kembali ke halaman masuk
      </ButtonLink>
    </form>
  );
}
