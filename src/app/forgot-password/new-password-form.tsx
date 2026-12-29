"use client";

import { useT } from "#use-t";
import { useActionState, useState } from "react";
import { ChoiceField } from "@/components/ui/choice-field";
import { heading } from "@/components/ui/direction";
import { PasswordField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { RETURN_PARAM } from "@/lib/routes";
import styles from "../login/login.module.css";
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
  const t = useT();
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
          label={t("Nomor ini dipakai beberapa akun. Untuk akun yang mana?", "Several accounts use this number. Which account is it for?")}
          name="account"
          value={chosen}
          onChange={setChosen}
          choices={accounts.map((a) => ({ value: String(a.id), label: a.role, hint: a.username }))}
        />
      ) : (
        only && (
          <p>
            {t(`Untuk akun ${only.role}, user ID`, `For the account ${only.role}, user ID`)} <strong className={styles.typed}>{only.username}</strong>.
          </p>
        )
      )}
      {/* So the phone saves the new password under the right user ID. */}
      <input hidden readOnly type="text" name="username" autoComplete="username" value={username ?? ""} />
      <PasswordField
        label={t("Kata sandi baru", "New password")}
        name="next"
        hint={t(`Minimal ${minLength} karakter.`, `At least ${minLength} characters.`)}
        minLength={minLength}
        autoComplete="new-password"
        enterKeyHint="next"
        autoFocus={!several}
        required
      />
      <PasswordField label={t("Ulangi kata sandi baru", "Repeat the new password")} name="repeat" autoComplete="new-password" enterKeyHint="go" required />
      <p className={styles.help}>{t("Perangkat lain yang masih masuk dengan akun ini akan keluar.", "Other devices still logged in with this account are logged out.")}</p>
      {state.error && (
        <Warning title={t(state.error.title)} tone="danger">
          {t(state.error.text)}
        </Warning>
      )}
      <SubmitButton pendingLabel={t("Sedang menyimpan", "Saving")}>{t("Simpan dan masuk", "Save and log in")}</SubmitButton>
    </form>
  );
}
