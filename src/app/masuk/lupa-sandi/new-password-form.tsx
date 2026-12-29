"use client";

import { useActionState, useState } from "react";
import { ChoiceField } from "@/components/ui/choice-field";
import { heading } from "@/components/ui/direction";
import { PasswordField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM } from "@/lib/routes";
import styles from "../masuk.module.css";
import { finishAction } from "./actions";

export function NewPasswordForm({
  accounts,
  minLength,
  returnTo,
}: {
  accounts: { id: number; username: string; role: string }[];
  minLength: number;
  returnTo: string | null;
}) {
  const [state, action] = useActionState(finishAction, { error: null, answers: 0 });
  const [chosen, setChosen] = useState<string | null>(null);
  const [only] = accounts;
  const several = accounts.length > 1;
  const username = several ? accounts.find((a) => String(a.id) === chosen)?.username : only?.username;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} onSubmit={() => heading("forward")} className={styles.form}>
      {returnTo && <input type="hidden" name={RETURN_PARAM} value={returnTo} />}
      <RequiredNote />
      {several ? (
        <ChoiceField
          label="Nomor ini dipakai beberapa akun. Untuk akun yang mana?"
          name="account"
          value={chosen}
          onChange={setChosen}
          choices={accounts.map((a) => ({ value: String(a.id), label: a.role, hint: a.username }))}
        />
      ) : (
        only && (
          <p>
            Untuk akun {only.role}, user ID <strong className={styles.typed}>{only.username}</strong>.
          </p>
        )
      )}
      {/* So the phone saves the new password under the right user ID. */}
      <input hidden readOnly type="text" name="username" autoComplete="username" value={username ?? ""} />
      <PasswordField
        label="Kata sandi baru"
        name="next"
        hint={`Minimal ${minLength} karakter.`}
        minLength={minLength}
        autoComplete="new-password"
        enterKeyHint="next"
        autoFocus={!several}
        required
      />
      <PasswordField label="Ulangi kata sandi baru" name="repeat" autoComplete="new-password" enterKeyHint="go" required />
      <p className={styles.help}>Perangkat lain yang masih masuk dengan akun ini akan keluar.</p>
      {state.error && (
        <Warning title={state.error.title} tone="danger">
          {state.error.text}
        </Warning>
      )}
      <SubmitButton pendingLabel="Sedang menyimpan">Simpan dan masuk</SubmitButton>
    </form>
  );
}
