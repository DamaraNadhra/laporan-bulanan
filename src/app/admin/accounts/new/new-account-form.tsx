"use client";

import { useT } from "#use-t";
import { useActionState, useState } from "react";
import { AccountFields, type AccountValues, type PlaceOption } from "@/components/admin/account-fields";
import styles from "@/components/admin/admin.module.css";
import { OneCredential } from "@/components/admin/credentials";
import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import { routes } from "@/lib/routes";
import { createAccountAction } from "../actions";

interface Props {
  kelompok: PlaceOption[];
  desas: PlaceOption[];
  usernames: string[];
  initial: AccountValues;
}

export function NewAccountForm(props: Props) {
  const [round, setRound] = useState(0);
  return <OneRound key={round} {...props} again={() => setRound(round + 1)} />;
}

function OneRound({ kelompok, desas, usernames, initial, again }: Props & { again: () => void }) {
  const t = useT();
  const [state, action] = useActionState(createAccountAction, { error: null, made: null });
  const [made] = state.made ?? [];
  if (made) {
    return (
      <div className={styles.stack}>
        <Notice title={t(`Akun ${made.name} sudah dibuat`, `The account of ${made.name} is ready`)} />
        <OneCredential account={made} />
        <Button tone="outline" icon="user-plus" onClick={again}>
          {t("Daftarkan akun lagi", "Add another account")}
        </Button>
        <ButtonLink tone="quiet" href={routes.admin.accounts}>
          {t("Selesai", "Done")}
        </ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className={styles.stack}>
      <RequiredNote />
      <AccountFields kelompok={kelompok} desas={desas} usernames={usernames} initial={initial} />
      {state.error && (
        <Warning title={t("Akun belum dibuat", "Account not created")} tone="danger">
          {t(state.error)}
        </Warning>
      )}
      <SubmitButton pendingLabel={t("Sedang membuat akun", "Creating account")}>{t("Buat akun", "Create account")}</SubmitButton>
    </form>
  );
}
