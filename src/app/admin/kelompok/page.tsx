import { getT, titled } from "@/lib/language/server";
import { both, plural } from "@/lib/language";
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

export const generateMetadata = titled(both("Kelompok", "Kelompok"));

export default async function KelompokPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const desas = await listDesa(db, viewer);
  const all = await listKelompok(db, viewer);
  // With one desa there is nothing to tell apart, so the list stays as plain as before.
  const several = desas.length > 1;
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active);
  return (
    <AppShell
      left={t("Kelompok", "Kelompok")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={!desas.length ? t("Belum ada desa", "No desa yet") : several ? t(`${desas.length} desa, ${all.length} kelompok`, `${desas.length} desa, ${all.length} kelompok`) : all.length ? t(`${all.length} kelompok`, `${all.length} kelompok`) : t("Belum ada kelompok", "No kelompok yet")}
      lead={desas.length ? t("Urutan di sini dipakai di semua daftar dan di laporan desa.", "This order is used in every list and in the desa report.") : t("Tambah desanya dulu, lalu kelompoknya.", "Add the desa first, then its kelompok.")}
      footer={
        desas.length ? (
          <ButtonLink href={routes.admin.newKelompok} icon="plus">
            {t("Tambah kelompok", "Add a kelompok")}
          </ButtonLink>
        ) : (
          <ButtonLink href={routes.admin.newDesa} icon="plus">
            {t("Tambah desa", "Add a desa")}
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
                  <Link href={routes.admin.oneDesa(d.slug)} aria-label={t(`Atur ${d.name}`, `Edit ${d.name}`)}>
                    {t("Atur", "Edit")}
                  </Link>
                </div>
              )}
              {several && own.length === 0 && <p className={styles.empty}>{t("Belum ada kelompok di desa ini.", "This desa has no kelompok yet.")}</p>}
              {own.length > 0 && (
                <Rows>
                  {own.map((k, i) => (
                    <Row
                      key={k.id}
                      href={routes.admin.oneKelompok(k.slug)}
                      name={k.name}
                      detail={t(`${accounts.filter((a) => a.kelompokId === k.id).length} akun, waktu ${timezoneLabel(k.timezone).split(",")[0]}`, `${plural(accounts.filter((a) => a.kelompokId === k.id).length, "account")}, ${timezoneLabel(k.timezone).split(",")[0]} time`)}
                    >
                      <form action={moveKelompokAction.bind(null, k.id, -1)}>
                        <IconButton type="submit" icon="arrow-up" label={t(`Naikkan ${k.name}`, `Move ${k.name} up`)} disabled={i === 0} />
                      </form>
                      <form action={moveKelompokAction.bind(null, k.id, 1)}>
                        <IconButton type="submit" icon="arrow-down" label={t(`Turunkan ${k.name}`, `Move ${k.name} down`)} disabled={i === own.length - 1} />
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
                {t("Atur", "Edit")} {desas[0].name}
              </ButtonLink>
            )}
            <ButtonLink href={routes.admin.newDesa} tone={several ? "outline" : "quiet"} icon="plus">
              {t("Tambah desa", "Add a desa")}
            </ButtonLink>
          </div>
        )}
      </div>
    </AppShell>
  );
}
