"use client";

import { logOutAction } from "@/app/masuk/actions";
import { routes } from "@/lib/routes";
import { ButtonLink } from "./button";
import { Icon } from "./icons";
import { Sheet } from "./sheet";
import { SubmitButton } from "./submit-button";
import styles from "./account-menu.module.css";

export interface Account {
  name: string;
  username: string;
  /** `Penerobos Sydney 1` */
  role: string;
  /** Set while admin has locked the system for this person. */
  lock?: { reason: string | null } | null;
}

export function AccountMenu({ account }: { account: Account }) {
  return (
    <Sheet
      title={account.name}
      description={`${account.role}. User ID: ${account.username}`}
      trigger={
        <button type="button" className={styles.trigger} aria-label="Akun">
          <Icon name="account" size={26} strokeWidth={2} />
        </button>
      }
    >
      <div className={styles.actions}>
        <ButtonLink href={routes.password} tone="outline" icon="key">
          Ganti kata sandi
        </ButtonLink>
        <ButtonLink href={routes.faq} tone="outline" icon="circle-question">
          Tanya jawab (FAQ)
        </ButtonLink>
        <form action={logOutAction}>
          <SubmitButton tone="outline" icon="log-out" pendingLabel="Sedang keluar">
            Keluar
          </SubmitButton>
        </form>
      </div>
    </Sheet>
  );
}
