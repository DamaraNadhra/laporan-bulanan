"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import { CopyButton } from "@/components/ui/copy-button";
import { Warning } from "@/components/ui/warning";
import type { Credentials } from "@/lib/data/accounts";
import styles from "./admin.module.css";

const message = (c: Credentials, t: Translate) =>
  t(
    `Akun Laporan Bulanan untuk ${c.name} (${t(c.role)})\nMasuk di: ${window.location.origin}\nUser ID: ${c.username}\nKata sandi: ${c.password}`,
    `Laporan Bulanan account for ${c.name} (${t(c.role)})\nLog in at: ${window.location.origin}\nUser ID: ${c.username}\nPassword: ${c.password}`,
  );

/** One new password. It is in this answer only: leaving the page loses it. */
export function OneCredential({ account }: { account: Credentials }) {
  const t = useT();
  return (
    <div className={styles.stack}>
      <dl className={styles.credentials}>
        <dt>{t("User ID", "User ID")}</dt>
        <dd>{account.username}</dd>
        <dt>{t("Kata sandi", "Password")}</dt>
        <dd>{account.password}</dd>
      </dl>
      {account.note && <p className={styles.derived}>{t(account.note)}</p>}
      <Warning title={t("Salin sekarang", "Copy it now")}>{t("Kata sandi ini hanya muncul sekali. Kalau hilang, atur ulang kata sandinya.", "This password is only shown once. If it gets lost, reset the password.")}</Warning>
      <CopyButtonFor accounts={[account]}>{t("Salin untuk dikirim", "Copy to send")}</CopyButtonFor>
    </div>
  );
}

/** Several new passwords. */
export function ManyCredentials({ accounts }: { accounts: Credentials[] }) {
  const t = useT();
  return (
    <div className={styles.stack}>
      <Warning title={t("Salin sekarang", "Copy it now")}>{t("Kata sandi ini hanya muncul sekali. Yang hilang harus diatur ulang satu per satu.", "These passwords are only shown once. If one gets lost, reset it for that person.")}</Warning>
      <CopyButtonFor accounts={accounts}>{t("Salin semua", "Copy all")}</CopyButtonFor>
      <ul className={styles.entries}>
        {accounts.map((a) => (
          <li key={a.id} className={styles.entry}>
            <strong>{a.name}</strong>
            <p className={styles.derived}>
              {t("User ID", "User ID")} <strong>{a.username}</strong>
            </p>
            <p className={styles.derived}>
              {t("Kata sandi", "Password")} <strong>{a.password}</strong>
            </p>
            {a.note && <p className={styles.remark}>{t(a.note)}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CopyButtonFor({ accounts, children }: { accounts: Credentials[]; children: string }) {
  const t = useT();
  // Only rendered after an action, so there is always a window.
  return <CopyButton text={accounts.map((c) => message(c, t)).join("\n\n")}>{children}</CopyButton>;
}
