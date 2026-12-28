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
import { deadlineText, formatDateTime } from "@/lib/time";
import styles from "./home.module.css";
import { HomeLinks } from "./home-links";

const RECENT = 6;

/** The KI: what waits for approval first, then how the other months stand. `all` is oldest first and never empty. */
export function KiHome({ account, all, shown, now }: { account: Account; all: ReportView[]; shown: ReportView; now: Date }) {
  const waiting = all.filter((r) => r.state === "submitted");
  const others = all.filter((r) => r.state !== "submitted").toReversed().slice(0, RECENT);
  const href = (r: ReportView) => routes.report(r.kelompok.slug, r.period.key);
  const first = waiting[0];
  const trend = recentTrend(all, shown.period, now);
  const title =
    waiting.length > 1
      ? `${waiting.length} laporan menunggu Anda`
      : first
        ? `Laporan ${first.period.label} menunggu Anda`
        : "Belum ada yang perlu diperiksa";
  return (
    <AppShell
      left={shown.kelompok.name}
      right={<MonthPicker current={(first ?? shown).period.key} months={monthChoices(all)} />}
      account={account}
      title={title}
      lead={first ? "Periksa dulu sebelum laporan masuk ke desa." : `Laporan muncul di sini setelah dikirim penerobos. ${now < shown.period.closesAt ? deadlineText(shown.period.deadlineAt, now) : ""}`}
      footer={first && <ButtonLink href={href(first)}>Periksa laporan {first.period.label}</ButtonLink>}
    >
      <div data-enter="each" className={styles.groups}>
        {waiting.length > 0 && (
          <section>
            <h2 className={styles.heading}>Menunggu persetujuan Anda</h2>
            <div data-rows className={styles.cards}>
              {waiting.map((r) => {
                const { previous } = earlierReports(r, all);
                const count = r.figures ? warnings(r.figures, previous && { figures: previous.figures, monthName: previous.name }).length : 0;
                return (
                  <Link key={r.period.key} className={styles.waiting} href={href(r)}>
                    <Icon name="stamp" />
                    <span className={styles.rowText}>
                      <strong className={styles.waitingName}>{r.period.label}</strong>
                      {r.submittedAt && `Terkirim ${formatDateTime(r.submittedAt, r.kelompok.timezone)}. `}
                      {count > 0 && `${count} hal perlu dilihat.`}
                    </span>
                    <LinkArrow size={22} />
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        {others.length > 0 && (
          <section>
            <h2 className={styles.heading}>Bulan lain</h2>
            <ul data-rows className={styles.rows}>
              {others.map((r) => (
                <li key={r.period.key}>
                  <Link data-wash className={styles.month} href={href(r)}>
                    <span className={styles.rowText}>{r.period.label}</span>
                    <Tag tone={STATE_TONE[r.state]}>
                      {r.state === "draft" ? `${STATE_LABEL.draft}, ${r.progress.done}/${r.progress.total}` : STATE_LABEL[r.state]}
                    </Tag>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {trend && (
          <section>
            <h2 className={styles.heading}>Perkembangan per bulan</h2>
            <TrendGraphs trend={trend} />
          </section>
        )}
        <HomeLinks periods={routes.periods(shown.kelompok.slug)} />
      </div>
    </AppShell>
  );
}
