import type { Metadata } from "next";
import styles from "@/components/admin/admin.module.css";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { getAccount } from "@/lib/data/account";
import { listHistory, type HistoryEntry } from "@/lib/data/history";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { formatDay, formatTime, SYDNEY } from "@/lib/time";
import { requireAdmin } from "../access";

export const metadata: Metadata = { title: "Riwayat" };

export default async function HistoryPage({ searchParams }: PageProps<"/admin/riwayat">) {
  const viewer = await requireAdmin();
  const db = getDb();
  const asked = Number((await searchParams).halaman ?? 1);
  const page = Number.isInteger(asked) && asked > 0 && asked < 10_000 ? asked : 1;
  const { entries, more } = await listHistory(db, viewer, page);
  const days = new Map<string, HistoryEntry[]>();
  for (const e of entries) {
    const day = formatDay(e.at, SYDNEY);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return (
    <AppShell
      left="Riwayat"
      back={routes.home}
      right={page > 1 ? `Halaman ${page}` : undefined}
      account={await getAccount(db, viewer)}
      title="Siapa melakukan apa"
      lead="Semua yang dikirim, disetujui, dibuka lagi, dan diatur. Jamnya waktu Sydney."
      leadIcon="history"
    >
      <div data-enter="each" className={styles.groups}>
        {[...days].map(([day, list]) => (
          <section key={day}>
            <h2 className={styles.heading}>{day}</h2>
            <ol className={styles.entries}>
              {list.map((e) => (
                <li key={e.key} className={styles.entry}>
                  <p>
                    <strong>{e.actor}</strong> {e.what}
                  </p>
                  {e.note && <p className={styles.note}>{e.note}</p>}
                  <time dateTime={e.at.toISOString()}>{formatTime(e.at, SYDNEY)}</time>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {entries.length === 0 && <p className={styles.empty}>Belum ada yang tercatat.</p>}
        <div className={styles.actions}>
          {more && (
            <ButtonLink tone="outline" href={`${routes.admin.history}?halaman=${page + 1}`}>
              Lihat yang lebih lama
            </ButtonLink>
          )}
          {page > 1 && (
            <ButtonLink tone="quiet" href={page === 2 ? routes.admin.history : `${routes.admin.history}?halaman=${page - 1}`}>
              Kembali ke yang lebih baru
            </ButtonLink>
          )}
        </div>
      </div>
    </AppShell>
  );
}
