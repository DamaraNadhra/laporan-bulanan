import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/admin/admin.module.css";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { listAccounts } from "@/lib/data/accounts";
import { listDesa } from "@/lib/data/desa-list";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { timezoneLabel } from "@/lib/timezones";
import { requireAdmin } from "../access";
import { moveKelompokAction } from "./actions";

export const metadata: Metadata = { title: "Kelompok" };

export default async function KelompokPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const desas = await listDesa(db, viewer);
  const all = await listKelompok(db, viewer);
  // With one desa there is nothing to tell apart, so the list stays as plain as before.
  const several = desas.length > 1;
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active);
  return (
    <AppShell
      left="Kelompok"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={!desas.length ? "Belum ada desa" : several ? `${desas.length} desa, ${all.length} kelompok` : all.length ? `${all.length} kelompok` : "Belum ada kelompok"}
      lead={desas.length ? "Urutan di sini dipakai di semua daftar dan di laporan desa." : "Tambah desanya dulu, lalu kelompoknya."}
      footer={
        desas.length ? (
          <ButtonLink href={routes.admin.newKelompok} icon="plus">
            Tambah kelompok
          </ButtonLink>
        ) : (
          <ButtonLink href={routes.admin.newDesa} icon="plus">
            Tambah desa
          </ButtonLink>
        )
      }
    >
      <div data-enter="each" className={styles.groups}>
        {desas.map((d) => {
          const own = all.filter((k) => k.desaId === d.id);
          return (
            <section key={d.id}>
              {several && (
                <div className={styles.headline}>
                  <h2 className={styles.heading}>{d.name}</h2>
                  <Link href={routes.admin.oneDesa(d.slug)} aria-label={`Atur ${d.name}`}>
                    Atur
                  </Link>
                </div>
              )}
              {several && own.length === 0 && <p className={styles.empty}>Belum ada kelompok di desa ini.</p>}
              {own.length > 0 && (
                <Rows>
                  {own.map((k, i) => (
                    <Row
                      key={k.id}
                      href={routes.admin.oneKelompok(k.slug)}
                      name={k.name}
                      detail={`${accounts.filter((a) => a.kelompokId === k.id).length} akun, waktu ${timezoneLabel(k.timezone).split(",")[0]}`}
                    >
                      <form action={moveKelompokAction.bind(null, k.id, -1)}>
                        <IconButton type="submit" icon="arrow-up" label={`Naikkan ${k.name}`} disabled={i === 0} />
                      </form>
                      <form action={moveKelompokAction.bind(null, k.id, 1)}>
                        <IconButton type="submit" icon="arrow-down" label={`Turunkan ${k.name}`} disabled={i === own.length - 1} />
                      </form>
                    </Row>
                  ))}
                </Rows>
              )}
            </section>
          );
        })}
        {desas.length > 0 && (
          <div className={styles.actions}>
            {!several && desas[0] && (
              <ButtonLink href={routes.admin.oneDesa(desas[0].slug)} tone="quiet" icon="pencil-line">
                Atur {desas[0].name}
              </ButtonLink>
            )}
            <ButtonLink href={routes.admin.newDesa} tone={several ? "outline" : "quiet"} icon="plus">
              Tambah desa
            </ButtonLink>
          </div>
        )}
      </div>
    </AppShell>
  );
}
