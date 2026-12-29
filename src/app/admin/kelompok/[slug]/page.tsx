import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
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

export const generateMetadata = titled(both("Kelompok", "Kelompok"));

const NEEDED = [
  { role: "penerobos", label: both("Belum ada penerobos", "No penerobos yet"), why: both("Belum ada yang bisa mengisi dan mengirim laporan", "Nobody can fill in and send the report yet") },
  { role: "ki", label: both("Belum ada KI", "No KI yet"), why: both("Belum ada yang bisa menyetujui laporan", "Nobody can approve the report yet") },
] as const;

export default async function OneKelompokPage({ params }: PageProps<"/admin/kelompok/[slug]">) {
  const t = await getT();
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
      left={t("Kelompok", "Kelompok")}
      back={routes.admin.kelompok}
      account={await getAccount(db, viewer)}
      title={k.name}
      lead={missing.length ? t("Kelompok ini butuh satu penerobos dan satu KI sebelum bisa melapor.", "This kelompok needs a penerobos and a KI before it can report.") : t("Penerobos dan KI sudah ada. Kelompok ini bisa melapor.", "There is a penerobos and a KI. This kelompok can report.")}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>{t("Akun", "Accounts")}</h2>
          <Rows>
            {missing.map((n) => (
              <Row key={n.role} href={add(n.role)} icon="user-plus" tone="danger" name={t(n.label)} detail={t(n.why)} alert />
            ))}
            {accounts.map((a) => (
              <Row key={a.id} href={routes.admin.account(a.id)} name={a.name} detail={`${shortRole(a.role)}, ${a.username}`} />
            ))}
          </Rows>
          <div className={styles.actions} style={{ marginTop: 16 }}>
            <ButtonLink href={add()} tone="outline" icon="user-plus">
              {t("Daftarkan akun", "Add an account")}
            </ButtonLink>
          </div>
        </section>
        <section>
          <h2 className={styles.heading}>{desas.length > 1 ? t("Desa, nama, dan zona waktu", "Desa, name and time zone") : t("Nama dan zona waktu", "Name and time zone")}</h2>
          <ActionForm action={updateKelompokAction.bind(null, k.id, k.slug)} submit={t("Simpan perubahan", "Save changes")} tone="outline">
            <KelompokFields
              name={k.name}
              timezone={k.timezone}
              desas={desas}
              desaId={k.desaId}
              nameHint={unused ? undefined : t(`User ID dan tautan laporan tetap memakai ${k.slug}.`, `User IDs and report links keep using ${k.slug}.`)}
            />
          </ActionForm>
          {unused && (
            <div style={{ marginTop: 10 }}>
              <ActionForm action={deleteKelompokAction.bind(null, k.id)} submit={t("Hapus kelompok ini", "Delete this kelompok")} pending={t("Sedang menghapus", "Deleting")} tone="quiet" />
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
