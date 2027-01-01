import { getT, titled } from "@/lib/language/server";
import { both, plural } from "@/lib/language";
import { AccountFields } from "@/components/admin/account-fields";
import styles from "@/components/admin/admin.module.css";
import clsx from "clsx";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { Notice } from "@/components/ui/notice";
import { PageHead } from "@/components/ui/page-head";
import { formatPhone } from "@/lib/accounts/phone";
import { getAccount } from "@/lib/data/account";
import { getAccountRow, listAccounts, placeName, shownUsername } from "@/lib/data/accounts";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { roleLabel } from "@/lib/labels";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { setActiveAction, setBlockedAction, updateAccountAction } from "../actions";
import { AccountList } from "../account-list";
import { listed, listStart } from "../listed";
import { NewAccountButtons } from "../new-buttons";
import { BlockAccount, PanelTop, RemoveAccount, ResetPassword } from "./account-actions";

export const generateMetadata = titled(both("Akun", "Accounts"));

export default async function AccountPage({ params, searchParams }: PageProps<"/admin/accounts/[id]">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const id = Number((await params).id);
  const db = getDb();
  const row = await orNotFound(getAccountRow(db, viewer, Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0));
  const self = row.id === viewer.id;
  const role = roleLabel(row, placeName(row), t);
  const all = await listAccounts(db, viewer);
  const active = all.filter((a) => a.active).length;
  const shell = {
    // A desktop keeps the list in sight, with this account beside it.
    listFirst: true,
    still: true,
    above: (
      <PageHead title={t(`${active} akun terdaftar`, `${plural(active, "account")} in use`)} lead={t("Satu akun untuk satu orang. Pilih namanya untuk mengubah, memblokir, atau mengeluarkan.", "One account for one person. Choose a name to change, block or remove it.")}>
        <NewAccountButtons />
      </PageHead>
    ),
    list: (
      <div className={styles.groups}>
        <AccountList accounts={all.map((a) => listed(a, t))} start={listStart(await searchParams)} selected={row.id} />
      </div>
    ),
    left: t("Akun", "Accounts"),
    back: routes.admin.accounts,
    account: await getAccount(db, viewer),
    title: row.name,
  };

  if (!row.active) {
    return (
      <AppShell {...shell} lead={t(`${role}. Akun ini sudah dikeluarkan dan tidak bisa dipakai masuk.`, `${role}. This account has been removed and cannot be used to log in.`)}>
        <p className={styles.intro}>
          {t("Kalau didaftarkan lagi, kata sandi lamanya tetap berlaku. User ID-nya kembali menjadi", "If you bring it back, the old password works again. The user ID becomes")} {shownUsername(row.username)}{t(", atau diberi huruf di belakang kalau sudah dipakai orang lain.", "again, or gets a letter at the end if someone else is using it.")}
        </p>
        <ActionForm action={setActiveAction.bind(null, row.id, true)} submit={t("Daftarkan lagi", "Bring back")} pending={t("Sedang mendaftarkan", "Bringing back")} />
      </AppShell>
    );
  }

  const place = row.level === "kelompok" ? String(row.kelompokId) : row.level === "desa" ? `desa-${row.desaId}` : "admin";
  return (
    <AppShell {...shell} wide lead={t(`${role}. User ID: ${row.username}${row.blockedAt ? ". Sedang diblokir." : ""}`, `${role}. User ID: ${row.username}${row.blockedAt ? ". Blocked for now." : ""}`)}>
      <div className={clsx(styles.columns, styles.beside)}>
        <ActionForm key={row.id} action={updateAccountAction.bind(null, row.id)} submit={t("Simpan perubahan", "Save changes")}>
          <AccountFields
            key={row.username}
            kelompok={(await listKelompok(db, viewer)).map(({ id, slug, name }) => ({ id, slug, name }))}
            desas={(await listDesa(db, viewer)).map(({ id, slug, name }) => ({ id, slug, name }))}
            usernames={all.map((a) => a.username)}
            initial={{ place, role: row.role ?? "", name: row.name, phone: row.phone ? formatPhone(row.phone) : "" }}
            current={row.username}
            lockPlace={self}
          />
        </ActionForm>
        {self ? (
          <p className={styles.derived}>{t("Ini akun Anda sendiri. Kata sandinya diganti lewat menu akun di kanan atas.", "This is your own account. Change its password in the account menu at the top right.")}</p>
        ) : (
          <div className={styles.actions}>
            {row.blockedAt && (
              <>
                <Notice icon="ban" title={t("Akun ini diblokir", "This account is blocked")}>
                  {t("Orangnya tidak bisa masuk dan tidak mendapat pesan WhatsApp.", "This person cannot log in and gets no WhatsApp messages.")}
                </Notice>
                <PanelTop />
                <ActionForm action={setBlockedAction.bind(null, row.id, false)} submit={t("Buka blokir", "Unblock")} pending={t("Sedang membuka blokir", "Unblocking")} />
              </>
            )}
            <ResetPassword id={row.id} name={row.name} />
            {!row.blockedAt && <BlockAccount id={row.id} name={row.name} />}
            <RemoveAccount id={row.id} name={row.name} username={row.username} />
          </div>
        )}
      </div>
    </AppShell>
  );
}
