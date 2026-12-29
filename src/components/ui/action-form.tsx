"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/form-state";
import { NOT_SENT } from "@/lib/form-state";
import { Notice } from "./notice";
import { RequiredNote } from "./required";
import { SubmitButton } from "./submit-button";
import { Warning } from "./warning";
import type { IconName } from "./icons";
import type { Button } from "./button";
import type { ComponentProps } from "react";
import styles from "./action-form.module.css";

export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;

/** A form with one button that says what went wrong, or that it was saved, and keeps what was typed. */
export function ActionForm({
  action,
  submit,
  pending = "Sedang menyimpan",
  saved = "Tersimpan",
  icon,
  tone,
  children,
}: {
  action: FormAction;
  /** What the button does: "Simpan batas kirim". */
  submit: string;
  pending?: string;
  saved?: string;
  icon?: IconName;
  tone?: ComponentProps<typeof Button>["tone"];
  children?: ReactNode;
}) {
  const [state, run] = useActionState(action, NOT_SENT);
  return (
    // React empties a form after its action. Someone who made a mistake should not have to type it all again.
    <form action={run} onReset={(e) => e.preventDefault()} className={styles.form}>
      <RequiredNote />
      {children}
      {state.error && (
        <Warning title="Belum tersimpan" tone="danger">
          {state.error}
        </Warning>
      )}
      {!state.error && state.saved > 0 && <Notice title={saved} />}
      <SubmitButton pendingLabel={pending} icon={icon} tone={tone}>
        {submit}
      </SubmitButton>
    </form>
  );
}
