"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import type { Text } from "@/lib/language";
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
  role: Text;
  /** Set while admin has locked the system for this person. */
  lock?: { reason: string | null } | null;
}

/** `named` writes "Akun" beside the icon. */
export function AccountMenu({ account, named = false }: { account: Account; named?: boolean }) {
  const t = useT();
  return (
    <Sheet
      title={account.name}
      description={`${t(account.role)}. User ID: ${account.username}`}
      trigger={
        <button type="button" className={clsx(styles.trigger, named && styles.named)} aria-label={named ? undefined : t("Akun", "Account")}>
          <Icon name="account" size={26} strokeWidth={2} />
          {named && t("Akun", "Account")}
        </button>
      }
    >
      <div className={styles.actions}>
        <ButtonLink href={routes.password} tone="outline" icon="key">
          {t("Ganti kata sandi", "Change password")}
        </ButtonLink>
        <ButtonLink href={routes.faq} tone="outline" icon="circle-question">
          {t("Tanya jawab (FAQ)", "Questions and answers (FAQ)")}
        </ButtonLink>
        <form action={logOutAction}>
          <SubmitButton tone="outline" icon="log-out" pendingLabel={t("Sedang keluar", "Logging out")}>
            {t("Keluar", "Log out")}
          </SubmitButton>
        </form>
      </div>
    </Sheet>
  );
}
