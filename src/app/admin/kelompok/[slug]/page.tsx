import type { Metadata } from "next";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { listAccounts, shortRole } from "@/lib/data/accounts";
import { listDesa } from "@/lib/data/desa-list";
import { getKelompok, isUnused } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, requireAdmin } from "../../access";
import { deleteKelompokAction, updateKelompokAction } from "../actions";
import { KelompokFields } from "../kelompok-fields";

export const metadata: Metadata = { title: "Kelompok" };

const NEEDED = [
  { role: "penerobos", label: "Belum ada penerobos", why: "Belum ada yang bisa mengisi dan mengirim laporan" },
  { role: "ki", label: "Belum ada KI", why: "Belum ada yang bisa menyetujui laporan" },
] as const;

export default async function OneKelompokPage({ params }: PageProps<"/admin/kelompok/[slug]">) {
  const viewer = await requireAdmin();
  const db = getDb();
  const k = await orNotFound(getKelompok(db, viewer, { slug: (await params).slug }));
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active && a.kelompokId === k.id);
  const desas = await listDesa(db, viewer);
  const unused = await isUnused(db, viewer, k.id);
  const missing = NEEDED.filter((n) => !accounts.some((a) => a.role === n.role));
  const add = (role?: string) => `${routes.admin.newAccount}?kelompok=${k.slug}${role ? `&peran=${role}` : ""}`;
  return (
    <AppShell
      wide
      left="Kelompok"
      back={routes.admin.kelompok}
      account={await getAccount(db, viewer)}
      title={k.name}
      lead={missing.length ? "Kelompok ini butuh satu penerobos dan satu KI sebelum bisa melapor." : "Penerobos dan KI sudah ada. Kelompok ini bisa melapor."}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>Akun</h2>
          <Rows>
            {missing.map((n) => (
              <Row key={n.role} href={add(n.role)} icon="user-plus" tone="danger" name={n.label} detail={n.why} alert />
            ))}
            {accounts.map((a) => (
              <Row key={a.id} href={routes.admin.account(a.id)} name={a.name} detail={`${shortRole(a.role)}, ${a.username}`} />
            ))}
          </Rows>
          <div className={styles.actions} style={{ marginTop: 16 }}>
            <ButtonLink href={add()} tone="outline" icon="user-plus">
              Daftarkan akun
            </ButtonLink>
          </div>
        </section>
        <section>
          <h2 className={styles.heading}>{desas.length > 1 ? "Desa, nama, dan zona waktu" : "Nama dan zona waktu"}</h2>
          <ActionForm action={updateKelompokAction.bind(null, k.id, k.slug)} submit="Simpan perubahan" tone="outline">
            <KelompokFields
              name={k.name}
              timezone={k.timezone}
              desas={desas}
              desaId={k.desaId}
              nameHint={unused ? undefined : `User ID dan tautan laporan tetap memakai ${k.slug}.`}
            />
          </ActionForm>
          {unused && (
            <div style={{ marginTop: 10 }}>
              <ActionForm action={deleteKelompokAction.bind(null, k.id)} submit="Hapus kelompok ini" pending="Sedang menghapus" tone="quiet" />
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
