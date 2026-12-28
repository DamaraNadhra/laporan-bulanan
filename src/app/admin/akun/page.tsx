import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import styles from "@/components/admin/admin.module.css";
import { formatPhone } from "@/lib/accounts/phone";
import { getAccount } from "@/lib/data/account";
import { listAccounts, placeName, shownUsername, shortRole } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../access";
import { AccountList, type ListedAccount } from "./account-list";
import { REMOVED } from "./groups";

export const metadata: Metadata = { title: "Akun" };

export default async function AccountsPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const rows = await listAccounts(db, viewer);
  const accounts: ListedAccount[] = rows.map((a) => ({
    id: a.id,
    group: !a.active ? REMOVED : a.level === "admin" ? "Admin" : (placeName(a) ?? ""),
    name: a.name,
    role: a.active ? shortRole(a.role) : `${shortRole(a.role)} ${placeName(a) ?? ""}`.trim(),
    username: shownUsername(a.username),
    phone: a.phone && formatPhone(a.phone),
    needsPhone: a.active && !a.phone && (a.role === "penerobos" || a.role === "ki"),
    blocked: a.blockedAt !== null,
  }));
  const active = rows.filter((a) => a.active).length;
  return (
    <AppShell
      left="Akun"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={`${active} akun terdaftar`}
      lead="Satu akun untuk satu orang. Ketuk namanya untuk mengubah, memblokir, atau mengeluarkan."
    >
      <div data-enter="each" className={styles.groups}>
        <div className={styles.actions}>
          <ButtonLink href={routes.admin.newAccount} icon="user-plus">
            Daftarkan akun
          </ButtonLink>
          <ButtonLink href={routes.admin.manyAccounts} tone="outline" icon="users-round">
            Daftarkan banyak sekaligus
          </ButtonLink>
        </div>
        <AccountList accounts={accounts} />
      </div>
    </AppShell>
  );
}
