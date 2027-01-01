"use client";

import { useT } from "#use-t";
import { useActionState, useState } from "react";
import { TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { Icon } from "@/components/ui/icons";
import { randomId } from "@/lib/random-id";
import { testAction, type TestState } from "../actions";
import styles from "../whatsapp.module.css";

const START: TestState = { phone: "", error: null, result: null };

export function TestForm({ sending }: { sending: boolean }) {
  const t = useT();
  const [state, action] = useActionState(testAction, START);
  // One id per answer: pressing twice before the answer comes is still one message.
  const [request, setRequest] = useState<{ after: TestState; id: string } | null>(null);
  return (
    <form
      action={(form) => {
        const id = request?.after === state ? request.id : randomId();
        setRequest({ after: state, id });
        form.set("requestId", id);
        action(form);
      }}
      className={styles.stack}
    >
      <RequiredNote />
      <TextField
        label={t("Kirim ke nomor", "Send to number")}
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="+61 400 000 000"
        hint={t("Kirim hanya ke nomor Anda sendiri atau orang yang sudah tahu.", "Only send to your own number or to someone who knows about it.")}
        error={state.error && t(state.error)}
        defaultValue={state.phone}
        key={state.phone}
        required
      />
      {!sending && !state.result && <p className={styles.intro}>{t("Notifikasi sedang mati, jadi pesan uji hanya dicatat dan tidak dikirim.", "Notifications are off, so a test message is only recorded and not sent.")}</p>}
      {state.result &&
        (state.result.ok ? (
          <p className={styles.good} role="status">
            <Icon name="circle-check" />
            <span>
              <strong>{t(state.result.title)}.</strong> {state.result.text && t(state.result.text)}
            </span>
          </p>
        ) : (
          <Warning title={t(state.result.title)}>{state.result.text && t(state.result.text)}</Warning>
        ))}
      <SubmitButton tone="outline" icon="send" pendingLabel={t("Sedang mengirim", "Sending")}>
        {t("Kirim pesan uji", "Send test message")}
      </SubmitButton>
    </form>
  );
}
