"use client";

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
  const [state, action] = useActionState(createAccountAction, { error: null, made: null });
  const [made] = state.made ?? [];
  if (made) {
    return (
      <div className={styles.stack}>
        <Notice title={`Akun ${made.name} sudah dibuat`} />
        <OneCredential account={made} />
        <Button tone="outline" icon="user-plus" onClick={again}>
          Daftarkan akun lagi
        </Button>
        <ButtonLink tone="quiet" href={routes.admin.accounts}>
          Selesai
        </ButtonLink>
      </div>
    );
  }
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className={styles.stack}>
      <RequiredNote />
      <AccountFields kelompok={kelompok} desas={desas} usernames={usernames} initial={initial} />
      {state.error && (
        <Warning title="Akun belum dibuat" tone="danger">
          {state.error}
        </Warning>
      )}
      <SubmitButton pendingLabel="Sedang membuat akun">Buat akun</SubmitButton>
    </form>
  );
}
