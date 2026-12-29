import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { listAccounts, shortRole } from "@/lib/data/accounts";
import { isDesaUnused, openDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { deleteDesaAction, updateDesaAction } from "../actions";

export const generateMetadata = titled(both("Desa", "Desa"));

export default async function OneDesaPage({ params }: PageProps<"/admin/desa/[slug]">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const d = await orNotFound(openDesa(db, viewer, { slug: (await params).slug }));
  const kelompok = (await listKelompok(db, viewer)).filter((k) => k.desaId === d.id);
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active && a.level === "desa" && a.desaId === d.id);
  const unused = await isDesaUnused(db, viewer, d.id);
  return (
    <AppShell
      wide
      left={t("Kelompok", "Kelompok")}
      back={routes.admin.kelompok}
      account={await getAccount(db, viewer)}
      title={d.name}
      lead={kelompok.length ? t(`${kelompok.length} kelompok: ${kelompok.map((k) => k.name).join(", ")}.`, `${kelompok.length} kelompok: ${kelompok.map((k) => k.name).join(", ")}.`) : t("Belum ada kelompok di desa ini.", "This desa has no kelompok yet.")}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>{t("Akun desa", "Desa accounts")}</h2>
          {accounts.length === 0 ? (
            <p className={styles.empty}>{t("Belum ada yang bisa membuka papan desa ini selain admin.", "Nobody but admin can open the board of this desa yet.")}</p>
          ) : (
            <Rows>
              {accounts.map((a) => (
                <Row key={a.id} href={routes.admin.account(a.id)} name={a.name} detail={`${shortRole(a.role)}, ${a.username}`} />
              ))}
            </Rows>
          )}
          <div className={styles.actions} style={{ marginTop: 16 }}>
            <ButtonLink href={`${routes.admin.newKelompok}?desa=${d.slug}`} tone={kelompok.length ? "outline" : undefined} icon="plus">
              {t("Tambah kelompok", "Add a kelompok")}
            </ButtonLink>
            <ButtonLink href={`${routes.admin.newAccount}?desa=${d.slug}`} tone="outline" icon="user-plus">
              {t("Daftarkan akun desa", "Add a desa account")}
            </ButtonLink>
          </div>
        </section>
        <section>
          <h2 className={styles.heading}>{t("Nama", "Name")}</h2>
          <ActionForm action={updateDesaAction.bind(null, d.id, d.slug)} submit={t("Simpan nama", "Save name")} tone="outline">
            <TextField
              label={t("Nama desa", "Name of the desa")}
              name="name"
              defaultValue={d.name}
              hint={unused ? undefined : t(`User ID tetap memakai ${d.slug}.`, `User IDs keep using ${d.slug}.`)}
              maxLength={40}
              autoComplete="off"
              required
            />
          </ActionForm>
          {unused && (
            <div style={{ marginTop: 10 }}>
              <ActionForm action={deleteDesaAction.bind(null, d.id)} submit={t("Hapus desa ini", "Delete this desa")} pending={t("Sedang menghapus", "Deleting")} tone="quiet" />
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
