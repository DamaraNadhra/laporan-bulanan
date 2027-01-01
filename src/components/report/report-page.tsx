import { getT } from "@/lib/language/server";
import { useT } from "#use-t";
import { plural, type Translate } from "@/lib/language";
import { TrendGraphs } from "@/components/graph/trend";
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
import { getApprovalLine } from "@/lib/data/wakil";
import { getDb } from "@/lib/db/client";
import { ITEM_HINT, ITEM_LABEL, ROLE_LABEL } from "@/lib/labels";
import type { Viewer } from "@/lib/permissions";
import { earlierReports, itemHeadline, NO_PREVIOUS, type Earlier } from "@/lib/report/compare";
import { offers, reopenedNotice, reportLead, reportTitle } from "@/lib/report/overview";
import { isEditable } from "@/lib/report/state";
import { stepQuery } from "@/lib/report/steps";
import { recentTrend } from "@/lib/report/trend";
import { EXTRA_ITEM, ITEMS, type ItemKey, type ReportFigures } from "@/lib/report/types";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import { formatDateTime, monthName, monthLabel } from "@/lib/time";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { reviewLinkWorks, whyNotTold } from "@/lib/whatsapp/review-link";
import { ReportContents } from "./contents";
import { ApprovalSteps } from "./approval-line";
import { PassOnButton, PullBackButton, ReviewButtons, SendButton } from "./decisions";
import { PageBehind } from "./grow-page";
import { ReportHistory } from "./history";
import { MonthPicker, type MonthChoice } from "./month-picker";
import { ReportPhotos } from "./photos";
import { ReviewChecks } from "./review";
import { ReportList } from "./report-list";
import { ReportTable } from "./report-table";
import { SheetBeside } from "./sheet-beside";
import { SheetParts } from "./sheet-parts";
import { UnsavedChanges } from "./unsaved";
import styles from "./report.module.css";

export const monthChoices = (all: ReportView[]): MonthChoice[] =>
  all.map((r) => ({
    key: r.period.key,
    href: routes.report(r.kelompok.slug, r.period.key),
    state: r.state,
    passed: r.passedTo !== null,
    progress: `${r.progress.done}/${r.progress.total}`,
  }));

function checksTitle(count: number, hasPrevious: boolean, t: Translate): { title: string; lead: string } {
  if (count) {
    const others = hasPrevious ? t("Bagian lain wajar.", "The other parts look normal.") : t(NO_PREVIOUS);
    return {
      title: t(`${count} hal perlu Anda lihat`, `${plural(count, "thing")} for you to look at`),
      lead: `${others} ${t("Kalau semua sudah benar, setujui laporannya. Setelah itu laporan terkunci.", "If everything is right, approve the report. After that it is locked.")}`,
    };
  }
  const changes = hasPrevious ? t("Tidak ada angka yang berubah jauh dari bulan lalu.", "No number changed much since last month.") : t(NO_PREVIOUS);
  return {
    title: t("Laporan siap Anda setujui", "The report is ready for you to approve"),
    lead: `${changes} ${t("Setelah disetujui, laporan terkunci.", "Once approved, the report is locked.")}`,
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
  const t = await getT();
  const { kelompok, period, figures } = report;
  const locked = Boolean(account.lock);
  const can = offers(report, viewer, locked);
  const earliers = earlierReports(report, all, t);
  const { previous } = earliers;
  const thisMonth = monthName(period.month, t);
  const name = { viewerId: viewer.id, kelompok: kelompok.slug, month: period.key };
  const checks = figures ? warnings(figures, previous && { figures: previous.figures, monthName: previous.name }, t) : [];
  const events = viewer.level === "desa" ? [] : await listReportEvents(getDb(), viewer, { kelompokId: kelompok.id, month: period }, now);
  const about = t(`Laporan ${monthLabel(period, t)}, ${kelompok.name}`, `${monthLabel(period, t)} report, ${kelompok.name}`);
  const line = report.state === "submitted" && viewer.level !== "desa" ? await getApprovalLine(getDb(), viewer, report) : null;
  // Nothing to say in a kelompok without a Wakil KI, or to the KI while the report is still with him.
  const showsLine = line !== null && line.wakil.length > 0 && (line.current !== null || !can.review);
  const passed = report.passedTo === null ? undefined : events.findLast((e) => e.type === "passed_on");
  const passedAt = passed && formatDateTime(passed.createdAt, kelompok.timezone, t);
  const kiName = line?.ki.map((p) => p.name).join(", ") || null;
  const returnedBy = events.findLast((e) => e.type === "returned")?.actorRole;
  const reopened = reopenedNotice(report.state, events, t);
  const review = can.review ? checksTitle(checks.length, previous !== null, t) : null;
  const otherMonth = isHome && (!can.fill || now >= period.closesAt) ? all.find((r) => r.period.key !== period.key && offers(r, viewer, locked).fill) : undefined;

  const trend = recentTrend(all, period, now, t);
  /** On a desktop a finished report is there to read, as its own sheet. */
  const showSheet = figures !== null && !can.review && (report.progress.complete || !can.fill);
  let footer = null;
  if (can.review) footer = <ReviewButtons name={name} revision={report.revision} about={about} signer={viewer.role === "wakil_ki" ? `${viewer.name}, ${t(ROLE_LABEL.wakil_ki)}` : viewer.name} notTold={await whyNotTold(getDb(), viewer, kelompok.id, "returned")} />;
  else if (can.send && figures) {
    const byWhatsApp = await reviewLinkWorks(getDb(), getWhatsApp(), viewer, kelompok.id);
    footer = (
      <div className={styles.stack}>
        {byWhatsApp && (
          <p className={styles.viaWhatsApp}>
            <WhatsAppMark />
            {t("KI dapat tautannya lewat WhatsApp.", "The KI gets the link by WhatsApp.")}
          </p>
        )}
        <SendButton name={name} report={{ figures, revision: report.revision, state: report.state }} />
      </div>
    );
  }
  else if (can.pullBack) footer = <PullBackButton name={name} />;
  else if (can.fill && report.progress.missing[0]) {
    const next = report.progress.missing[0];
    const label = t(ITEM_LABEL[next]).toLowerCase();
    footer = (
      <ButtonLink href={routes.fill(kelompok.slug, period.key) + stepQuery(next)}>
        {report.progress.done ? t(`Lanjut isi ${label}`, `Continue with ${label}`) : t(`Mulai isi ${label}`, `Start with ${label}`)}
      </ButtonLink>
    );
  } else if (can.reopen) {
    footer = (
      <ButtonLink href={routes.admin.report(kelompok.slug, period.key)} tone="outline" icon="lock-open">
        {t("Buka lagi laporan ini", "Reopen this report")}
      </ButtonLink>
    );
  }

  return (
    <PageBehind>
      <SheetParts>
        <AppShell
          left={isHome ? kelompok.name : t("Beranda", "Home")}
          back={isHome ? undefined : routes.home}
          right={<MonthPicker current={period.key} months={monthChoices(all)} />}
          account={account}
          title={review?.title ?? reportTitle(report, viewer, t)}
          lead={review?.lead ?? (passed ? t(`Diteruskan ${passedAt} waktu setempat, oleh ${passed.actorName}.`, `Passed on ${passedAt} local time, by ${passed.actorName}.`) : reportLead(report, now, t))}
          leadIcon={isEditable(report.state) ? "calendar-clock" : report.state === "approved" ? "lock" : undefined}
          hero={
            isEditable(report.state) ? (
              <ProgressDots id={`${kelompok.slug} ${period.key}`} progress={report.progress} />
            ) : undefined
          }
          footer={footer}
          list={viewer.level === "kelompok" && figures && !can.review && <ReportList name={name} figures={figures} previous={previous} warned={can.fill ? checks.map((c) => c.item) : []} draft={report.status !== "approved"} fill={can.fill} sheetBeside={showSheet} />}
          side={can.review && figures && checks.length > 0 && <ReviewChecks checks={checks} figures={figures} previous={previous} monthName={thisMonth} />}
        >
          <div data-enter="each" className={styles.groups}>
            {can.fill && figures && <UnsavedChanges name={name} report={{ figures, revision: report.revision, state: report.state }} />}
            {reopened && (
              <Warning title={reopened.title}>
                <p>{reopened.text}</p>
                {reopened.reason && <p>{t(`Alasan admin: ${reopened.reason}`, `Reason from admin: ${reopened.reason}`)}</p>}
              </Warning>
            )}
            {report.returnNote && <Warning title={returnedBy === "wakil_ki" ? t("Catatan Wakil KI", "Note from the Wakil KI") : t("Catatan KI", "Note from the KI")}>{report.returnNote}</Warning>}
            {showsLine && (
              <ApprovalSteps line={line} since={passedAt ?? null}>
                {can.passOn && line.next && (
                  <PassOnButton
                    name={name}
                    about={about}
                    next={line.next}
                    holder={line.current ? `${line.current.name} (${t(ROLE_LABEL.wakil_ki)})` : kiName && `${kiName} (${t(ROLE_LABEL.ki)})`}
                    ki={kiName}
                    notTold={await whyNotTold(getDb(), viewer, kelompok.id, "passed_on", line.next.id)}
                  />
                )}
              </ApprovalSteps>
            )}
            {otherMonth && (
              <SummaryLine
                icon="calendar-clock"
                name={t(`${monthLabel(otherMonth.period, t)} sudah bisa diisi`, `${monthLabel(otherMonth.period, t)} can already be filled in`)}
                value={`${otherMonth.progress.done}/${otherMonth.progress.total}`}
                href={routes.report(kelompok.slug, otherMonth.period.key)}
              />
            )}
            {can.review && figures && <div className="desk-only"><ReportTable figures={figures} {...earliers} monthName={thisMonth} flagged={checks.map((c) => c.field)} /></div>}
            {showSheet && <SheetBeside viewer={viewer} kelompokId={kelompok.id} month={period} now={now} />}
            {can.review && figures && checks.length > 0 && (
              <ReviewChecks phone checks={checks} figures={figures} previous={previous} monthName={thisMonth} />
            )}
            {figures === null ? (
              <p>{t("Isi laporan bisa dilihat setelah disetujui.", "You can read the report once it is approved.")}</p>
            ) : can.fill ? (
              <Items report={report} figures={figures} previous={previous} warned={checks.map((c) => c.item)} />
            ) : (
              <section className="phone-only">
                <h2 className={styles.heading}>{t(`Isi laporan ${thisMonth}`, `The ${thisMonth} report`)}</h2>
                {!previous && !can.review && <p className={styles.noPrevious}>{t(NO_PREVIOUS)}</p>}
                <ReportContents figures={figures} {...earliers} />
              </section>
            )}
            {figures && <ReportPhotos viewer={viewer} report={report} editable={can.fill} />}
            {figures && <SummaryLine className={viewer.level === "kelompok" && !can.review ? "phone-only" : undefined} icon="file-text" name={t("Lihat lembar laporan", "See the report sheet")} value={report.status === "approved" ? "PDF" : t("Draf", "Draft")} href={routes.sheet(kelompok.slug, period.key)} />}
            {trend && (
              <section>
                <h2 className={styles.heading}>{t("Perkembangan per bulan", "Month by month")}</h2>
                <TrendGraphs trend={trend} t={t} />
              </section>
            )}
            <ReportHistory events={events} timezone={kelompok.timezone} />
            {isHome && <HomeLinks periods={routes.periods(kelompok.slug)} />}
          </div>
        </AppShell>
      </SheetParts>
    </PageBehind>
  );
}

/** The six items while the report is being filled in: unfinished ones first, in red, then the optional one. Each one leads to its form. */
function Items({ report, figures, previous, warned }: { report: ReportView; figures: ReportFigures; previous: Earlier | null; warned: string[] }) {
  const t = useT();
  const { missing, complete } = report.progress;
  const href = (item: ItemKey) => routes.fill(report.kelompok.slug, report.period.key) + stepQuery(item);
  const finished = ITEMS.filter((item) => !missing.includes(item));
  const extra = itemHeadline(figures, EXTRA_ITEM, previous, t);
  return (
    <>
      {missing.length > 0 && (
        <section className="phone-only">
          <h2 className={`${styles.heading} ${styles.todo}`}>{t("Belum diisi", "Not filled in yet")}</h2>
          <div data-rows className={styles.cards}>
            {missing.map((item) => (
              <ItemCard key={item} icon={ITEM_ICON[item]} name={t(ITEM_LABEL[item])} hint={t(ITEM_HINT[item])} href={href(item)} />
            ))}
          </div>
        </section>
      )}
      {finished.length > 0 && (
        <section className="phone-only">
          <h2 className={styles.heading}>{complete ? t(`Isi laporan ${monthName(report.period.month, t)}`, `The ${monthName(report.period.month, t)} report`) : t("Sudah selesai", "Done")}</h2>
          {finished.map((item) => {
            const headline = itemHeadline(figures, item, previous, t);
            return (
              <SummaryLine
                key={item}
                icon={ITEM_ICON[item]}
                name={t(ITEM_LABEL[item])}
                value={headline?.value}
                note={
                  <>
                    {headline?.note}
                    {warned.includes(item) && <span className={styles.warned}>{t("Coba cek lagi", "Please check again")}</span>}
                  </>
                }
                href={href(item)}
              />
            );
          })}
        </section>
      )}
      <section className="phone-only">
        <h2 className={styles.heading}>{t("Kalau ada", "If there are any")}</h2>
        <Rows>
          <Row
            href={href(EXTRA_ITEM)}
            icon={ITEM_ICON[EXTRA_ITEM]}
            name={t(ITEM_LABEL[EXTRA_ITEM])}
            detail={!extra && t(ITEM_HINT[EXTRA_ITEM])}
            end={extra?.value}
          />
        </Rows>
      </section>
    </>
  );
}
