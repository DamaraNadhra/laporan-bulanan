import { HomeLinks } from "@/components/home/home-links";
import { AppShell } from "@/components/ui/app-shell";
import type { Account } from "@/components/ui/account-menu";
import { ButtonLink } from "@/components/ui/button";
import { ITEM_ICON } from "@/components/ui/icons";
import { ItemCard, SummaryLine } from "@/components/ui/item-card";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Row, Rows } from "@/components/ui/rows";
import { Warning } from "@/components/ui/warning";
import { WhatsAppMark } from "@/components/ui/whatsapp-mark";
import { listReportEvents, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { ITEM_HINT, ITEM_LABEL } from "@/lib/labels";
import type { Viewer } from "@/lib/permissions";
import { earlierReports, itemHeadline, NO_PREVIOUS, type Earlier } from "@/lib/report/compare";
import { offers, reportLead, reportTitle } from "@/lib/report/overview";
import { isEditable } from "@/lib/report/state";
import { stepQuery } from "@/lib/report/steps";
import { EXTRA_ITEM, ITEMS, type ItemKey, type ReportFigures } from "@/lib/report/types";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import { monthName } from "@/lib/time";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { reviewLinkWorks } from "@/lib/whatsapp/review-link";
import { ReportContents } from "./contents";
import { PullBackButton, ReviewButtons, SendButton } from "./decisions";
import { PageBehind } from "./grow-page";
import { ReportHistory } from "./history";
import { MonthPicker, type MonthChoice } from "./month-picker";
import { ReportPhotos } from "./photos";
import { ReviewChecks } from "./review";
import { UnsavedChanges } from "./unsaved";
import styles from "./report.module.css";

export const monthChoices = (all: ReportView[]): MonthChoice[] =>
  all.map((r) => ({
    key: r.period.key,
    href: routes.report(r.kelompok.slug, r.period.key),
    state: r.state,
    progress: `${r.progress.done}/${r.progress.total}`,
  }));

function checksTitle(count: number, hasPrevious: boolean): { title: string; lead: string } {
  if (count) {
    return {
      title: `${count} hal perlu Anda lihat`,
      lead: `${hasPrevious ? "Bagian lain wajar." : NO_PREVIOUS} Kalau semua sudah benar, setujui laporannya. Setelah itu laporan terkunci.`,
    };
  }
  return {
    title: "Laporan siap Anda setujui",
    lead: `${hasPrevious ? "Tidak ada angka yang berubah jauh dari bulan lalu." : NO_PREVIOUS} Setelah disetujui, laporan terkunci.`,
  };
}

/** One month's report for whoever is looking: what is left to fill in, the KI's review, or the finished report. */
export async function ReportPage({
  viewer,
  account,
  report,
  all,
  now,
  isHome = false,
}: {
  viewer: Viewer;
  account: Account;
  report: ReportView;
  /** Every month of this kelompok, from `listKelompokReports`. */
  all: ReportView[];
  now: Date;
  isHome?: boolean;
}) {
  const { kelompok, period, figures } = report;
  const locked = Boolean(account.lock);
  const can = offers(report, viewer, locked);
  const earliers = earlierReports(report, all);
  const { previous } = earliers;
  const thisMonth = monthName(period.month);
  const name = { viewerId: viewer.id, kelompok: kelompok.slug, month: period.key };
  const checks = figures ? warnings(figures, previous && { figures: previous.figures, monthName: previous.name }) : [];
  const events = viewer.level === "desa" ? [] : await listReportEvents(getDb(), viewer, { kelompokId: kelompok.id, month: period }, now);
  const review = can.review ? checksTitle(checks.length, previous !== null) : null;
  const otherMonth = isHome && (!can.fill || now >= period.closesAt) ? all.find((r) => r.period.key !== period.key && offers(r, viewer, locked).fill) : undefined;

  let footer = null;
  if (can.review) footer = <ReviewButtons name={name} revision={report.revision} />;
  else if (can.send && figures) {
    const byWhatsApp = await reviewLinkWorks(getDb(), getWhatsApp(), viewer, kelompok.id);
    footer = (
      <div className={styles.stack}>
        {byWhatsApp && (
          <p className={styles.viaWhatsApp}>
            <WhatsAppMark />
            KI dapat tautannya lewat WhatsApp.
          </p>
        )}
        <SendButton name={name} report={{ figures, revision: report.revision, state: report.state }} />
      </div>
    );
  }
  else if (can.pullBack) footer = <PullBackButton name={name} />;
  else if (can.fill && report.progress.missing[0]) {
    const next = report.progress.missing[0];
    footer = (
      <ButtonLink href={routes.fill(kelompok.slug, period.key) + stepQuery(next)}>
        {report.progress.done ? "Lanjut" : "Mulai"} isi {ITEM_LABEL[next].toLowerCase()}
      </ButtonLink>
    );
  } else if (can.reopen) {
    footer = (
      <ButtonLink href={routes.admin.report(kelompok.slug, period.key)} tone="outline" icon="lock-open">
        Buka lagi laporan ini
      </ButtonLink>
    );
  }

  return (
<<<<<<< HEAD
    <PageBehind>
      <AppShell
        left={isHome ? kelompok.name : "Beranda"}
        back={isHome ? undefined : routes.home}
        right={<MonthPicker current={period.key} months={monthChoices(all)} />}
        account={account}
        title={review?.title ?? reportTitle(report, viewer)}
        lead={review?.lead ?? reportLead(report, now)}
        leadIcon={isEditable(report.state) ? "calendar-clock" : report.state === "locked" ? "lock" : undefined}
        hero={
          isEditable(report.state) ? (
            <ProgressDots id={`${kelompok.slug} ${period.key}`} progress={report.progress} />
          ) : report.state === "approved" && report.graceEndsAt ? (
            <span className={styles.timeLeft}>
              <Icon name="clock" size={20} />
              <TimeLeft until={report.graceEndsAt} now={now} />
            </span>
          ) : undefined
        }
        footer={footer}
      >
        <div data-enter="each" className={styles.groups}>
          {can.fill && figures && <UnsavedChanges name={name} report={{ figures, revision: report.revision, state: report.state }} />}
          {report.returnNote && <Warning title="Catatan KI">{report.returnNote}</Warning>}
          {otherMonth && (
            <SummaryLine
              icon="calendar-clock"
              name={`${otherMonth.period.label} sudah bisa diisi`}
              value={`${otherMonth.progress.done}/${otherMonth.progress.total}`}
              href={routes.report(kelompok.slug, otherMonth.period.key)}
            />
          )}
          {can.review && figures && checks.length > 0 && (
            <ReviewChecks checks={checks} figures={figures} previous={previous} monthName={thisMonth} />
          )}
          {figures === null ? (
            <p>Isi laporan bisa dilihat setelah disetujui KI.</p>
          ) : can.fill ? (
            <Items report={report} figures={figures} previous={previous} warned={checks.map((c) => c.item)} />
          ) : (
            <section>
              <h2 className={styles.heading}>Isi laporan {thisMonth}</h2>
              {!previous && !can.review && <p className={styles.noPrevious}>{NO_PREVIOUS}</p>}
              <ReportContents figures={figures} {...earliers} />
            </section>
          )}
          {figures && <ReportPhotos viewer={viewer} report={report} editable={can.fill} />}
          {figures && <SummaryLine icon="file-text" name="Lihat lembar laporan" value={report.status === "approved" ? "PDF" : "Draf"} href={routes.sheet(kelompok.slug, period.key)} />}
          <ReportHistory events={events} timezone={kelompok.timezone} />
          {isHome && <HomeLinks periods={routes.periods(kelompok.slug)} />}
        </div>
      </AppShell>
    </PageBehind>
=======
    <AppShell
      left={isHome ? kelompok.name : "Beranda"}
      back={isHome ? undefined : routes.home}
      right={<MonthPicker current={period.key} months={monthChoices(all)} />}
      account={account}
      title={review?.title ?? reportTitle(report, viewer)}
      lead={review?.lead ?? reportLead(report, now)}
      leadIcon={isEditable(report.state) ? "calendar-clock" : report.state === "approved" ? "lock" : undefined}
      hero={
        isEditable(report.state) ? (
          <ProgressDots progress={report.progress} />
        ) : undefined
      }
      footer={footer}
    >
      <div className={styles.groups}>
        {can.fill && figures && <UnsavedChanges name={name} report={{ figures, revision: report.revision, state: report.state }} />}
        {report.returnNote && <Warning title="Catatan KI">{report.returnNote}</Warning>}
        {otherMonth && (
          <SummaryLine
            icon="calendar-clock"
            name={`${otherMonth.period.label} sudah bisa diisi`}
            value={`${otherMonth.progress.done}/${otherMonth.progress.total}`}
            href={routes.report(kelompok.slug, otherMonth.period.key)}
          />
        )}
        {can.review && figures && checks.length > 0 && (
          <ReviewChecks checks={checks} figures={figures} previous={previous} monthName={thisMonth} />
        )}
        {figures === null ? (
          <p>Isi laporan bisa dilihat setelah disetujui KI.</p>
        ) : can.fill ? (
          <Items report={report} figures={figures} previous={previous} warned={checks.map((c) => c.item)} />
        ) : (
          <section>
            <h2 className={styles.heading}>Isi laporan {thisMonth}</h2>
            {!previous && !can.review && <p className={styles.noPrevious}>{NO_PREVIOUS}</p>}
            <ReportContents figures={figures} {...earliers} />
          </section>
        )}
        {figures && <ReportPhotos viewer={viewer} report={report} editable={can.fill} />}
        {figures && <SummaryLine icon="file-text" name="Lihat lembar laporan" value={report.status === "approved" ? "PDF" : "Draf"} href={routes.sheet(kelompok.slug, period.key)} />}
        <ReportHistory events={events} timezone={kelompok.timezone} />
        {isHome && <HomeLinks periods={routes.periods(kelompok.slug)} />}
      </div>
    </AppShell>
>>>>>>> origin/feat/persetujuan-final
  );
}

/** The six items while the report is being filled in: unfinished ones first, in red, then the optional one. Each one leads to its form. */
function Items({ report, figures, previous, warned }: { report: ReportView; figures: ReportFigures; previous: Earlier | null; warned: string[] }) {
  const { missing, complete } = report.progress;
  const href = (item: ItemKey) => routes.fill(report.kelompok.slug, report.period.key) + stepQuery(item);
  const finished = ITEMS.filter((item) => !missing.includes(item));
  const extra = itemHeadline(figures, EXTRA_ITEM, previous);
  return (
    <>
      {missing.length > 0 && (
        <section>
          <h2 className={`${styles.heading} ${styles.todo}`}>Belum diisi</h2>
          <div data-rows className={styles.cards}>
            {missing.map((item) => (
              <ItemCard key={item} icon={ITEM_ICON[item]} name={ITEM_LABEL[item]} hint={ITEM_HINT[item]} href={href(item)} />
            ))}
          </div>
        </section>
      )}
      {finished.length > 0 && (
        <section>
          <h2 className={styles.heading}>{complete ? `Isi laporan ${monthName(report.period.month)}` : "Sudah selesai"}</h2>
          {finished.map((item) => {
            const headline = itemHeadline(figures, item, previous);
            return (
              <SummaryLine
                key={item}
                icon={ITEM_ICON[item]}
                name={ITEM_LABEL[item]}
                value={headline?.value}
                note={
                  <>
                    {headline?.note}
                    {warned.includes(item) && <span className={styles.warned}>Coba cek lagi</span>}
                  </>
                }
                href={href(item)}
              />
            );
          })}
        </section>
      )}
      <section>
        <h2 className={styles.heading}>Kalau ada</h2>
        <Rows>
          <Row
            href={href(EXTRA_ITEM)}
            icon={ITEM_ICON[EXTRA_ITEM]}
            name={ITEM_LABEL[EXTRA_ITEM]}
            detail={!extra && ITEM_HINT[EXTRA_ITEM]}
            end={extra?.value}
          />
        </Rows>
      </section>
    </>
  );
}
