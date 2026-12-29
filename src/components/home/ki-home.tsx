import { useT } from "#use-t";
import { plural } from "@/lib/language";
import clsx from "clsx";
import Link from "next/link";
import { TrendGraphs } from "@/components/graph/trend";
import type { Account } from "@/components/ui/account-menu";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { LinkArrow } from "@/components/ui/link-arrow";
import { STATE_TONE, Tag } from "@/components/ui/tag";
import { MonthPicker } from "@/components/report/month-picker";
import { monthChoices } from "@/components/report/report-page";
import type { ReportView } from "@/lib/data/reports";
import { STATE_LABEL } from "@/lib/labels";
import { earlierReports } from "@/lib/report/compare";
import { recentTrend } from "@/lib/report/trend";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import { deadlineText, formatDateTime, monthLabel } from "@/lib/time";
import styles from "./home.module.css";
import { HomeLinks } from "./home-links";

const RECENT = 6;

/** The KI: what waits for approval first, then how the other months stand. `all` is oldest first and never empty. */
export function KiHome({ account, all, shown, now }: { account: Account; all: ReportView[]; shown: ReportView; now: Date }) {
  const t = useT();
  const waiting = all.filter((r) => r.state === "submitted");
  const others = all.filter((r) => r.state !== "submitted").toReversed().slice(0, RECENT);
  const href = (r: ReportView) => routes.report(r.kelompok.slug, r.period.key);
  const first = waiting[0];
  const trend = recentTrend(all, shown.period, now, t);
  const title =
    waiting.length > 1
      ? t(`${waiting.length} laporan menunggu Anda`, `${plural(waiting.length, "report is", "reports are")} waiting for you`)
      : first
        ? t(`Laporan ${monthLabel(first.period, t)} menunggu Anda`, `The ${monthLabel(first.period, t)} report is waiting for you`)
        : t("Belum ada yang perlu diperiksa", "Nothing to check yet");
  return (
    <AppShell
      left={shown.kelompok.name}
      right={<MonthPicker current={(first ?? shown).period.key} months={monthChoices(all)} />}
      account={account}
      title={title}
      lead={first ? t("Periksa dulu sebelum laporan masuk ke desa.", "Check the report before it goes to the desa.") : t(`Laporan muncul di sini setelah dikirim penerobos. ${now < shown.period.closesAt ? deadlineText(shown.period.deadlineAt, now, t) : ""}`, `A report appears here once the penerobos has sent it. ${now < shown.period.closesAt ? deadlineText(shown.period.deadlineAt, now, t) : ""}`)}
      footer={first && <ButtonLink href={href(first)}>{t(`Periksa laporan ${monthLabel(first.period, t)}`, `Check the ${monthLabel(first.period, t)} report`)}</ButtonLink>}
    >
      <div data-enter="each" className={clsx(styles.groups, styles.ki)}>
        {waiting.length > 0 && (
          <section>
            <h2 className={styles.heading}>{t("Menunggu persetujuan Anda", "Waiting for your approval")}</h2>
            <div data-rows className={styles.cards}>
              {waiting.map((r) => {
                const { previous } = earlierReports(r, all, t);
                const count = r.figures ? warnings(r.figures, previous && { figures: previous.figures, monthName: previous.name }, t).length : 0;
                return (
                  <Link key={r.period.key} className={styles.waiting} href={href(r)}>
                    <Icon name="stamp" />
                    <span className={styles.rowText}>
                      <strong className={styles.waitingName}>{monthLabel(r.period, t)}</strong>
                      {r.submittedAt && t(`Terkirim ${formatDateTime(r.submittedAt, r.kelompok.timezone, t)}. `, `Sent ${formatDateTime(r.submittedAt, r.kelompok.timezone, t)}. `)}
                      {count > 0 && t(`${count} hal perlu dilihat.`, `${plural(count, "thing")} to look at.`)}
                    </span>
                    <LinkArrow size={22} />
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        {others.length > 0 && (
          <section className={styles.others}>
            <h2 className={styles.heading}>{t("Bulan lain", "Other months")}</h2>
            <ul data-rows className={styles.rows}>
              {others.map((r) => (
                <li key={r.period.key}>
                  <Link data-wash className={styles.month} href={href(r)}>
                    <span className={styles.rowText}>{monthLabel(r.period, t)}</span>
                    <Tag tone={STATE_TONE[r.state]}>
                      {r.state === "draft" ? `${t(STATE_LABEL.draft)}, ${r.progress.done}/${r.progress.total}` : t(STATE_LABEL[r.state])}
                    </Tag>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {trend && (
          <section>
            <h2 className={styles.heading}>{t("Perkembangan per bulan", "Month by month")}</h2>
            <TrendGraphs trend={trend} t={t} />
          </section>
        )}
        <HomeLinks periods={routes.periods(shown.kelompok.slug)} />
      </div>
    </AppShell>
  );
}
