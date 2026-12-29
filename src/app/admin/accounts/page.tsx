import { getT, titled } from "@/lib/language/server";
import { both, plural } from "@/lib/language";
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

export const generateMetadata = titled(both("Akun", "Accounts"));

export default async function AccountsPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const rows = await listAccounts(db, viewer);
  const accounts: ListedAccount[] = rows.map((a) => ({
    id: a.id,
    group: !a.active ? t("Sudah dikeluarkan", "Removed") : a.level === "admin" ? "Admin" : (placeName(a) ?? ""),
    last: !a.active ? "removed" : a.level === "admin" ? "admin" : undefined,
    name: a.name,
    role: a.active ? shortRole(a.role) : `${shortRole(a.role)} ${placeName(a) ?? ""}`.trim(),
    username: shownUsername(a.username),
    phone: a.phone && formatPhone(a.phone),
    needsPhone: a.active && !a.phone && (a.level === "admin" || a.role === "penerobos" || a.role === "ki"),
    blocked: a.blockedAt !== null,
  }));
  const active = rows.filter((a) => a.active).length;
  return (
    <AppShell
      left={t("Akun", "Accounts")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={t(`${active} akun terdaftar`, `${plural(active, "account")} in use`)}
      lead={t("Satu akun untuk satu orang. Ketuk namanya untuk mengubah, memblokir, atau mengeluarkan.", "One account for one person. Tap a name to change, block or remove it.")}
    >
      <div data-enter="each" className={styles.groups}>
        <div className={styles.actions}>
          <ButtonLink href={routes.admin.newAccount} icon="user-plus">
            {t("Daftarkan akun", "Add an account")}
          </ButtonLink>
          <ButtonLink href={routes.admin.manyAccounts} tone="outline" icon="users-round">
            {t("Daftarkan banyak sekaligus", "Add several at once")}
          </ButtonLink>
        </div>
        <AccountList accounts={accounts} />
      </div>
    </AppShell>
  );
}
