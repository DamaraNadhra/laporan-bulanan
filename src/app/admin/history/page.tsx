import clsx from "clsx";
import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { StillList } from "@/components/ui/still-list";
import still from "@/components/ui/still-list.module.css";
import { getAccount } from "@/lib/data/account";
import { listHistory, type HistoryEntry } from "@/lib/data/history";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { formatDay, formatTime, SYDNEY } from "@/lib/time";
import { requireAdmin } from "../access";

export const generateMetadata = titled(both("Riwayat", "History"));

export default async function HistoryPage({ searchParams }: PageProps<"/admin/history">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const asked = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(asked) && asked > 0 && asked < 10_000 ? asked : 1;
  const { entries, more } = await listHistory(db, viewer, page, undefined, t);
  const days = new Map<string, HistoryEntry[]>();
  for (const e of entries) {
    const day = formatDay(e.at, SYDNEY, t);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return (
    <AppShell
      left={t("Riwayat", "History")}
      back={routes.home}
      right={page > 1 ? t(`Halaman ${page}`, `Page ${page}`) : undefined}
      account={await getAccount(db, viewer)}
      title={t("Siapa melakukan apa", "Who did what")}
      lead={t("Semua yang dikirim, disetujui, dibuka lagi, dan diatur. Jamnya waktu Sydney.", "Everything that was sent, approved, reopened and set. Times are in Sydney time.")}
      leadIcon="history"
      still
    >
      <StillList label={t("Riwayat", "History")} from={String(page)} data-enter="each" className={styles.groups}>
        {[...days].map(([day, list]) => (
          <section key={day}>
            <h2 className={clsx(styles.heading, still.head)}>{day}</h2>
            <ol className={styles.entries}>
              {list.map((e) => (
                <li key={e.key} className={styles.entry}>
                  <p>
                    <strong>{e.actor}</strong> {e.what}
                  </p>
                  {e.note && <p className={styles.note}>{e.note}</p>}
                  <time dateTime={e.at.toISOString()}>{formatTime(e.at, SYDNEY, t)}</time>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {entries.length === 0 && <p className={styles.empty}>{t("Belum ada yang tercatat.", "Nothing recorded yet.")}</p>}
        <div className={styles.actions}>
          {more && (
            <ButtonLink tone="outline" href={`${routes.admin.history}?page=${page + 1}`}>
              {t("Lihat yang lebih lama", "See older ones")}
            </ButtonLink>
          )}
          {page > 1 && (
            <ButtonLink tone="quiet" href={page === 2 ? routes.admin.history : `${routes.admin.history}?page=${page - 1}`}>
              {t("Kembali ke yang lebih baru", "Back to newer ones")}
            </ButtonLink>
          )}
        </div>
      </StillList>
    </AppShell>
  );
}
