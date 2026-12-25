"use client";

import { CopyButton } from "@/components/ui/copy-button";
import { Warning } from "@/components/ui/warning";
import type { Credentials } from "@/lib/data/accounts";
import styles from "./admin.module.css";

const message = (c: Credentials) =>
  `Akun Laporan Bulanan untuk ${c.name} (${c.role})\nMasuk di: ${window.location.origin}\nUser ID: ${c.username}\nKata sandi: ${c.password}`;

/** One new password. It is in this answer only: leaving the page loses it. */
export function OneCredential({ account }: { account: Credentials }) {
  return (
    <div className={styles.stack}>
      <dl className={styles.credentials}>
        <dt>User ID</dt>
        <dd>{account.username}</dd>
        <dt>Kata sandi</dt>
        <dd>{account.password}</dd>
      </dl>
      {account.note && <p className={styles.derived}>{account.note}</p>}
      <Warning title="Salin sekarang">Kata sandi ini hanya muncul sekali. Kalau hilang, atur ulang kata sandinya.</Warning>
      <CopyButtonFor accounts={[account]}>Salin untuk dikirim</CopyButtonFor>
    </div>
  );
}

/** Several new passwords. */
export function ManyCredentials({ accounts }: { accounts: Credentials[] }) {
  return (
    <div className={styles.stack}>
      <Warning title="Salin sekarang">Kata sandi ini hanya muncul sekali. Yang hilang harus diatur ulang satu per satu.</Warning>
      <CopyButtonFor accounts={accounts}>Salin semua</CopyButtonFor>
      <ul className={styles.entries}>
        {accounts.map((a) => (
          <li key={a.id} className={styles.entry}>
            <strong>{a.name}</strong>
            <p className={styles.derived}>
              User ID <strong>{a.username}</strong>
            </p>
            <p className={styles.derived}>
              Kata sandi <strong>{a.password}</strong>
            </p>
            {a.note && <p className={styles.remark}>{a.note}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CopyButtonFor({ accounts, children }: { accounts: Credentials[]; children: string }) {
  // Only rendered after an action, so there is always a window.
  return <CopyButton text={accounts.map(message).join("\n\n")}>{children}</CopyButton>;
}
