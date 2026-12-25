import type { Metadata } from "next";
import { AccountFields } from "@/components/admin/account-fields";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { formatPhone } from "@/lib/accounts/phone";
import { getAccount } from "@/lib/data/account";
import { getAccountRow, listAccounts, shownUsername } from "@/lib/data/accounts";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { roleLabel } from "@/lib/labels";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { setActiveAction, updateAccountAction } from "../actions";
import { DeactivateAccount, ResetPassword } from "./account-actions";

export const metadata: Metadata = { title: "Akun" };

export default async function AccountPage({ params }: PageProps<"/admin/akun/[id]">) {
  const viewer = await requireAdmin();
  const id = Number((await params).id);
  const db = getDb();
  const row = await orNotFound(getAccountRow(db, viewer, Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0));
  const self = row.id === viewer.id;
  const role = roleLabel(row, row.kelompokName);
  const shell = {
    left: "Akun",
    back: routes.admin.accounts,
    account: await getAccount(db, viewer),
    title: row.name,
  };

  if (!row.active) {
    return (
      <AppShell {...shell} lead={`${role}. Akun ini nonaktif dan tidak bisa dipakai masuk.`}>
        <p className={styles.intro}>
          Kalau diaktifkan lagi, kata sandi lamanya tetap berlaku. User ID-nya kembali menjadi {shownUsername(row.username)}, atau
          diberi huruf di belakang kalau sudah dipakai orang lain.
        </p>
        <ActionForm action={setActiveAction.bind(null, row.id, true)} submit="Aktifkan lagi" pending="Sedang mengaktifkan" />
      </AppShell>
    );
  }

  const place = row.level === "kelompok" ? String(row.kelompokId) : row.level;
  return (
    <AppShell {...shell} wide lead={`${role}. User ID: ${row.username}`}>
      <div className={styles.columns}>
        <ActionForm action={updateAccountAction.bind(null, row.id)} submit="Simpan perubahan">
          <AccountFields
            key={row.username}
            kelompok={(await listKelompok(db, viewer)).map(({ id, slug, name }) => ({ id, slug, name }))}
            usernames={(await listAccounts(db, viewer)).map((a) => a.username)}
            initial={{ place, role: row.role ?? "", name: row.name, phone: row.phone ? formatPhone(row.phone) : "" }}
            current={row.username}
            lockPlace={self}
          />
        </ActionForm>
        {self ? (
          <p className={styles.derived}>Ini akun Anda sendiri. Kata sandinya diganti lewat menu akun di kanan atas.</p>
        ) : (
          <div className={styles.actions}>
            <ResetPassword id={row.id} name={row.name} />
            <DeactivateAccount id={row.id} name={row.name} username={row.username} />
          </div>
        )}
      </div>
    </AppShell>
  );
}
