"use client";

import { useT } from "#use-t";
import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import styles from "../login/login.module.css";
import { askAction } from "./actions";

export function AskForm({ backToLogin }: { backToLogin: string }) {
  const t = useT();
  const [state, action] = useActionState(askAction, { login: "", error: null, answers: 0 });
  return (
    <form action={action} onSubmit={() => heading("forward")} className={styles.form}>
      <p>{t("Kode 6 angka dikirim ke WhatsApp nomor HP yang terdaftar di akun Anda.", "A 6-digit code is sent by WhatsApp to the phone number in your account.")}</p>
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
        enterKeyHint="send"
        required
      />
      {state.error && (
        <Warning title={t(state.error.title)} tone="danger">
          {t(state.error.text)}
        </Warning>
      )}
      <SubmitButton pendingLabel={t("Sedang meminta kode", "Asking for a code")}>{t("Kirim kode", "Send code")}</SubmitButton>
      <ButtonLink tone="quiet" href={backToLogin} data-nav="back">
        {t("Kembali ke halaman masuk", "Back to the login page")}
      </ButtonLink>
    </form>
  );
}
