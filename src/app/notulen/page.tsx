import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { IconLink } from "@/components/ui/icon-button";
import { Rows } from "@/components/ui/rows";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listNotulen, listNotulenYears, type NotulenItem } from "@/lib/data/notulen";
import { getDb } from "@/lib/db/client";
import { notulenType } from "@/lib/db/schema";
import { NOTULEN_LABEL } from "@/lib/labels";
import { canUploadNotulen, canViewNotulen } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { monthLabel, monthName } from "@/lib/time";
import { DeleteNotulen } from "./delete-notulen";
import { NotulenFilter } from "./notulen-filter";
import styles from "./notulen.module.css";
import row from "./row.module.css";

export const metadata: Metadata = { title: "Notulen" };

const size = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

export default async function NotulenPage({ searchParams }: PageProps<"/notulen">) {
  const viewer = await requireViewer();
  const query = await searchParams;
  const db = getDb();
  const years = await listNotulenYears(db, viewer);
  const year = years.find((y) => String(y) === query.tahun);
  const month = Array.from({ length: 12 }, (_, i) => i + 1).find((m) => String(m) === query.bulan);
  // Kelompok accounts see one kind, so there is nothing for them to choose.
  const seesDesa = canViewNotulen(viewer, "desa");
  const type = seesDesa ? notulenType.enumValues.find((t) => t === query.jenis) : undefined;
  const items = await listNotulen(db, viewer, { year, month, type });
  const canUpload = canUploadNotulen(viewer);

  const months = new Map<string, NotulenItem[]>();
  for (const n of items) months.set(monthLabel(n), [...(months.get(monthLabel(n)) ?? []), n]);
  const period = month && year ? monthLabel({ month, year }) : month ? monthName(month) : year ? String(year) : "";
  return (
    <AppShell
      left="Notulen"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={items.length ? `${items.length} notulen${period && ` ${period}`}` : `Belum ada notulen${period && ` ${period}`}`}
      lead={seesDesa ? "Notulen bertanda Hanya desa tidak terlihat oleh kelompok." : "Hasil musyawarah pleno desa-kelompok."}
      footer={
        canUpload && (
          <ButtonLink href={routes.notulenUpload} icon="upload">
            Unggah notulen
          </ButtonLink>
        )
      }
    >
      <div className={styles.groups}>
        {years.length > 0 && (
          <NotulenFilter years={years} month={month} year={year} type={type} withType={seesDesa} />
        )}
        {[...months].map(([label, list]) => (
          <section key={label}>
            <h2 className={styles.heading}>{label}</h2>
            <Rows>
              {list.map((n) => (
                <li key={n.id} className={row.row}>
                  <a className={row.open} href={routes.notulenFile(n.id)} target="_blank" rel="noopener">
                    <Icon name="file-text" />
                    <span className={row.text}>
                      <strong className={row.title}>{n.title}</strong>
                      <span className={row.detail}>
                        {NOTULEN_LABEL[n.type]}, {size(n.sizeBytes)}
                      </span>
                      {n.visibility === "desa" && (
                        <span className={row.detail}>
                          <span className={styles.only}>
                            <Icon name="lock" size={15} /> Hanya desa
                          </span>
                        </span>
                      )}
                    </span>
                  </a>
                  <IconLink icon="download" label={`Unduh ${n.title}`} href={routes.notulenFile(n.id, true)} />
                  {n.canDelete && <DeleteNotulen id={n.id} title={n.title} />}
                </li>
              ))}
            </Rows>
          </section>
        ))}
        {items.length === 0 && (
          <p className={styles.empty}>
            {years.length
              ? "Coba pilih bulan atau tahun lain."
              : canUpload
                ? "Unggah PDF yang pertama. Notulen pleno desa-kelompok langsung bisa dibaca semua kelompok."
                : "Notulen akan muncul di sini setelah diunggah desa."}
          </p>
        )}
      </div>
    </AppShell>
  );
}
