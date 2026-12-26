import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Desa" };

export default async function OneDesaPage({ params }: PageProps<"/admin/desa/[slug]">) {
  const viewer = await requireAdmin();
  const db = getDb();
  const d = await orNotFound(openDesa(db, viewer, { slug: (await params).slug }));
  const kelompok = (await listKelompok(db, viewer)).filter((k) => k.desaId === d.id);
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active && a.level === "desa" && a.desaId === d.id);
  const unused = await isDesaUnused(db, viewer, d.id);
  return (
    <AppShell
      wide
      left="Kelompok"
      back={routes.admin.kelompok}
      account={await getAccount(db, viewer)}
      title={d.name}
      lead={kelompok.length ? `${kelompok.length} kelompok: ${kelompok.map((k) => k.name).join(", ")}.` : "Belum ada kelompok di desa ini."}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>Akun desa</h2>
          {accounts.length === 0 ? (
            <p className={styles.empty}>Belum ada yang bisa membuka papan desa ini selain admin.</p>
          ) : (
            <Rows>
              {accounts.map((a) => (
                <Row key={a.id} href={routes.admin.account(a.id)} name={a.name} detail={`${shortRole(a.role)}, ${a.username}`} />
              ))}
            </Rows>
          )}
          <div className={styles.actions} style={{ marginTop: 16 }}>
            <ButtonLink href={`${routes.admin.newKelompok}?desa=${d.slug}`} tone={kelompok.length ? "outline" : undefined} icon="plus">
              Tambah kelompok
            </ButtonLink>
            <ButtonLink href={`${routes.admin.newAccount}?desa=${d.slug}`} tone="outline" icon="user-plus">
              Daftarkan akun desa
            </ButtonLink>
          </div>
        </section>
        <section>
          <h2 className={styles.heading}>Nama</h2>
          <ActionForm action={updateDesaAction.bind(null, d.id, d.slug)} submit="Simpan nama" tone="outline">
            <TextField
              label="Nama desa"
              name="name"
              defaultValue={d.name}
              hint={unused ? undefined : `User ID tetap memakai ${d.slug}.`}
              maxLength={40}
              autoComplete="off"
              required
            />
          </ActionForm>
          {unused && (
            <div style={{ marginTop: 10 }}>
              <ActionForm action={deleteDesaAction.bind(null, d.id)} submit="Hapus desa ini" pending="Sedang menghapus" tone="quiet" />
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
