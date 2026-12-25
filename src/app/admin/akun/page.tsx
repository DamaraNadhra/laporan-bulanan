import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import styles from "@/components/admin/admin.module.css";
import { formatPhone } from "@/lib/accounts/phone";
import { getAccount } from "@/lib/data/account";
import { listAccounts, shownUsername, shortRole } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../access";
import { AccountList, type ListedAccount } from "./account-list";

export const metadata: Metadata = { title: "Akun" };

export default async function AccountsPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const rows = await listAccounts(db, viewer);
  const accounts: ListedAccount[] = rows.map((a) => ({
    id: a.id,
    group: !a.active ? "Nonaktif" : a.level === "admin" ? "Admin" : a.level === "desa" ? "Desa" : (a.kelompokName ?? ""),
    name: a.name,
    role: a.active ? shortRole(a.role) : `${shortRole(a.role)} ${a.kelompokName ?? (a.level === "desa" ? "desa" : "")}`.trim(),
    username: shownUsername(a.username),
    phone: a.phone && formatPhone(a.phone),
    needsPhone: a.active && !a.phone && (a.role === "penerobos" || a.role === "ki"),
  }));
  const active = rows.filter((a) => a.active).length;
  return (
    <AppShell
      left="Akun"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={`${active} akun aktif`}
      lead="Satu akun untuk satu orang. Ketuk namanya untuk mengubah atau mengatur ulang kata sandi."
    >
      <div className={styles.groups}>
        <div className={styles.actions}>
          <ButtonLink href={routes.admin.newAccount} icon="user-plus">
            Tambah akun
          </ButtonLink>
          <ButtonLink href={routes.admin.manyAccounts} tone="outline" icon="users-round">
            Tambah banyak sekaligus
          </ButtonLink>
        </div>
        <AccountList accounts={accounts} />
      </div>
    </AppShell>
  );
}
