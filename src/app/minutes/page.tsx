import clsx from "clsx";
import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { IconLink } from "@/components/ui/icon-button";
import { Rows } from "@/components/ui/rows";
import { StillList } from "@/components/ui/still-list";
import still from "@/components/ui/still-list.module.css";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { listNotulen, listNotulenYears, type NotulenItem } from "@/lib/data/notulen";
import { getDb } from "@/lib/db/client";
import { notulenType } from "@/lib/db/schema";
import { NOTULEN_LABEL } from "@/lib/labels";
import { formatBytes } from "@/lib/report/format";
import { canUploadNotulen, canViewNotulen } from "@/lib/permissions";
import { NOTULEN_PARAM, routes } from "@/lib/routes";
import { monthLabel, monthName } from "@/lib/time";
import { DeleteNotulen } from "./delete-notulen";
import { NotulenFilter } from "./notulen-filter";
import styles from "./notulen.module.css";
import row from "./row.module.css";

export const generateMetadata = titled(both("Notulen", "Notulen"));

export default async function NotulenPage({ searchParams }: PageProps<"/minutes">) {
  const t = await getT();
  const viewer = await requireViewer();
  const query = await searchParams;
  const db = getDb();
  const years = await listNotulenYears(db, viewer);
  const year = years.find((y) => String(y) === query.year);
  const month = Array.from({ length: 12 }, (_, i) => i + 1).find((m) => String(m) === query.month);
  // Kelompok accounts see one kind, so there is nothing for them to choose.
  const seesDesa = canViewNotulen(viewer, "desa");
  const type = seesDesa ? notulenType.enumValues.find((t) => NOTULEN_PARAM[t] === query.type) : undefined;
  const items = await listNotulen(db, viewer, { year, month, type });
  const account = await getAccount(db, viewer);
  const canUpload = canUploadNotulen(viewer) && !account.lock;
  const several = (await listDesa(db, viewer)).length > 1;

  const months = new Map<string, NotulenItem[]>();
  for (const n of items) months.set(monthLabel(n, t), [...(months.get(monthLabel(n, t)) ?? []), n]);
  const period = month && year ? monthLabel({ month, year }, t) : month ? monthName(month, t) : year ? String(year) : "";
  return (
    <AppShell
      left={t("Notulen", "Notulen")}
      back={routes.home}
      account={account}
      title={items.length ? t(`${items.length} notulen${period && ` ${period}`}`, `${items.length} notulen${period && ` for ${period}`}`) : t(`Belum ada notulen${period && ` ${period}`}`, `No notulen${period && ` for ${period}`} yet`)}
      lead={seesDesa ? t("Notulen bertanda Hanya desa tidak terlihat oleh kelompok.", "Notulen marked Desa only cannot be seen by the kelompok.") : t("Hasil musyawarah pleno desa-kelompok.", "Minutes of the desa-kelompok plenary.")}
      still
      footer={
        canUpload && (
          <ButtonLink href={routes.notulenUpload} icon="upload">
            {t("Unggah notulen", "Upload notulen")}
          </ButtonLink>
        )
      }
    >
      <div data-enter="each" className={styles.groups}>
        {years.length > 0 && (
          <NotulenFilter years={years} month={month} year={year} type={type} withType={seesDesa} />
        )}
        <StillList label={t("Notulen", "Notulen")} from={`${month} ${year} ${type}`} data-enter="each" className={styles.groups}>
          {[...months].map(([label, list]) => (
            <section key={label}>
              <h2 className={clsx(styles.heading, still.head)}>{label}</h2>
              <Rows>
                {list.map((n) => (
                  <li key={n.id} className={row.row}>
                    <a data-wash className={row.open} href={routes.notulenFile(n.id)} target="_blank" rel="noopener">
                      <Icon name="file-text" />
                      <span className={row.text}>
                        <strong className={row.title}>{n.title}</strong>
                        <span className={row.detail}>
                          {several && `${n.desa}, `}
                          {t(NOTULEN_LABEL[n.type])}, {formatBytes(n.sizeBytes, t)}
                        </span>
                        {n.visibility === "desa" && (
                          <span className={row.detail}>
                            <span className={styles.only}>
                              <Icon name="lock" size={15} /> {t("Hanya desa", "Desa only")}
                            </span>
                          </span>
                        )}
                      </span>
                    </a>
                    <IconLink icon="download" label={t(`Unduh ${n.title}`, `Download ${n.title}`)} href={routes.notulenFile(n.id, true)} />
                    {n.canDelete && !account.lock && <DeleteNotulen id={n.id} title={n.title} />}
                  </li>
                ))}
              </Rows>
            </section>
          ))}
          {items.length === 0 && (
            <p className={styles.empty}>
              {years.length
                ? t("Coba pilih bulan atau tahun lain.", "Try another month or year.")
                : canUpload
                  ? t("Unggah PDF yang pertama. Notulen pleno desa-kelompok langsung bisa dibaca semua kelompok.", "Upload the first PDF. Every kelompok can read the notulen of the desa-kelompok plenary at once.")
                  : t("Notulen akan muncul di sini setelah diunggah desa.", "Notulen appear here once the desa has uploaded them.")}
            </p>
          )}
        </StillList>
      </div>
    </AppShell>
  );
}
