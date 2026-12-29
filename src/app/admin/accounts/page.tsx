import { getT, titled } from "@/lib/language/server";
import { both, plural } from "@/lib/language";
import clsx from "clsx";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import styles from "@/components/admin/admin.module.css";
import { getAccount } from "@/lib/data/account";
import { listAccounts } from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../access";
import { AccountList } from "./account-list";
import { listed } from "./listed";
import { NewAccountButtons } from "./new-buttons";

export const generateMetadata = titled(both("Akun", "Accounts"));

export default async function AccountsPage({ searchParams }: PageProps<"/admin/accounts">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const rows = await listAccounts(db, viewer);
  const accounts = rows.map((a) => listed(a, t));
  const withoutPhone = (await searchParams).phone === "missing";
  const active = rows.filter((a) => a.active).length;
  return (
    <AppShell
      left={t("Akun", "Accounts")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={t(`${active} akun terdaftar`, `${plural(active, "account")} in use`)}
      actions={<NewAccountButtons />}
      lead={
        <>
          <span className="phone-only">{t("Satu akun untuk satu orang. Ketuk namanya untuk mengubah, memblokir, atau mengeluarkan.", "One account for one person. Tap a name to change, block or remove it.")}</span>
          <span className="desk-only">{t("Satu akun untuk satu orang. Pilih namanya untuk mengubah, memblokir, atau mengeluarkan.", "One account for one person. Choose a name to change, block or remove it.")}</span>
        </>
      }
    >
      <div data-enter="each" className={clsx(styles.groups, styles.full)}>
        <div className={clsx("phone-only", styles.actions)}>
          <ButtonLink href={routes.admin.newAccount} icon="user-plus">
            {t("Daftarkan akun", "Add an account")}
          </ButtonLink>
          <ButtonLink href={routes.admin.manyAccounts} tone="outline" icon="users-round">
            {t("Daftarkan banyak sekaligus", "Add several at once")}
          </ButtonLink>
        </div>
        <AccountList accounts={accounts} withoutPhone={withoutPhone} />
      </div>
    </AppShell>
  );
}
