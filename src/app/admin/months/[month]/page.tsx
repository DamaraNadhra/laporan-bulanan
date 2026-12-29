import { getT, titled } from "@/lib/language/server";
import { useT } from "#use-t";
import { both, type Translate } from "@/lib/language";
import { notFound } from "next/navigation";
import styles from "@/components/admin/admin.module.css";
import { ReportRows } from "@/components/admin/report-rows";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { getAdminPeriod, type AdminPeriod } from "@/lib/data/periods";
import { listReports, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { addMonths, deadlineText, formatDateTime, monthLabel, parseMonthKey, SYDNEY, toInputs } from "@/lib/time";
import { orNotFound, requireAdmin } from "../../access";
import { closeMonthAction, reopenMonthAction, setDeadlineAction } from "../actions";

export const generateMetadata = titled(both("Bulan", "Months"));

const sydney = (date: Date, t: Translate) => `${formatDateTime(date, SYDNEY, t)} ${t("waktu Sydney", "Sydney time")}`;
const WEEK_MS = 7 * 86_400_000;

export default async function MonthPage({ params }: PageProps<"/admin/months/[month]">) {
  const t = await getT();
  const viewer = await requireAdmin();
  const month = parseMonthKey((await params).month) ?? notFound();
  const db = getDb();
  const now = new Date();
  const period = await orNotFound(getAdminPeriod(db, viewer, month, now));
  const started = now >= period.opensAt;
  const reports = started ? await listReports(db, viewer, month, now) : [];
  const arrived = reports.filter((r) => r.status === "approved").length;
  const closed = now >= period.closesAt;
  return (
    <AppShell
      wide
      left={t("Bulan", "Months")}
      back={routes.admin.months}
      account={await getAccount(db, viewer)}
      title={closed ? t(`${monthLabel(period, t)} sudah ditutup`, `${monthLabel(period, t)} is closed`) : monthLabel(period, t)}
      lead={closed ? t(`Ditutup ${sydney(period.closesAt, t)}${period.closedByAdmin ? " oleh admin" : ""}.`, `Closed ${sydney(period.closesAt, t)}${period.closedByAdmin ? " by admin" : ""}.`) : deadlineText(period.deadlineAt, now, t)}
      leadIcon={closed ? "lock" : "calendar-clock"}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>
            {started ? t(`${arrived} dari ${reports.length} laporan sudah masuk`, `${arrived} of ${reports.length} reports are in`) : t("Bulan ini belum dimulai", "This month has not started yet")}
          </h2>
          {started ? (
            <>
              <p className={styles.intro}>{t("Ketuk satu kelompok untuk membuka lagi laporannya atau melihat riwayatnya.", "Tap a kelompok to reopen its report or see its history.")}</p>
              <ReportRows reports={reports} desas={await listDesa(db, viewer)} />
            </>
          ) : (
            <p className={styles.intro}>
              {t(`Laporan bisa diisi mulai ${sydney(period.opensAt, t)}. Batas kirimnya sudah bisa diatur.`, `The report can be filled in from ${sydney(period.opensAt, t)}. You can already set the deadline.`)}
            </p>
          )}
        </section>
        {closed ? <Reopen period={period} now={now} /> : <Open period={period} reports={reports} started={started} />}
      </div>
    </AppShell>
  );
}

function Open({ period, reports, started }: { period: AdminPeriod; reports: ReportView[]; started: boolean }) {
  const t = useT();
  const deadline = toInputs(period.deadlineAt, SYDNEY);
  const unsent = reports.filter((r) => r.status === "draft" || r.status === "returned").map((r) => r.kelompok.name);
  return (
    <div className={styles.groups}>
      <section>
        <h2 className={styles.heading}>{t("Batas kirim", "Deadline")}</h2>
        <ActionForm action={setDeadlineAction.bind(null, period.key)} submit={t("Simpan batas kirim", "Save deadline")} saved={t("Batas kirim tersimpan", "Deadline saved")}>
          <div className={styles.pair}>
            <TextField key={deadline.date} label={t("Tanggal", "Date")} name="date" type="date" defaultValue={deadline.date} required />
            <TextField key={deadline.time} label={t("Jam", "Time")} name="time" type="time" defaultValue={deadline.time} required />
          </div>
          <p className={styles.derived}>
            {t("Waktu Sydney.", "Sydney time.")} {period.isDefault ? t("Ini masih batas kirim bawaan. ", "This is still the default deadline. ") : ""}
            {!period.isFirst && t(`Saat batas ini lewat, ${monthLabel(addMonths(period, -1), t)} ditutup.`, `When this deadline passes, ${monthLabel(addMonths(period, -1), t)} closes.`)}
          </p>
        </ActionForm>
      </section>
      {started && (
        <section>
          <h2 className={styles.heading}>{t("Tutup bulan ini", "Close this month")}</h2>
          <p className={styles.intro}>{t("Kalau dibiarkan, bulan ini tertutup sendiri", "If you do nothing, this month closes by itself")} {sydney(period.closesAt, t)}.</p>
          <Sheet
            title={t(`Tutup ${monthLabel(period, t)} sekarang?`, `Close ${monthLabel(period, t)} now?`)}
            description={
              unsent.length
                ? t(`Belum dikirim: ${unsent.join(", ")}. Laporannya tidak bisa diisi lagi, tapi tetap bisa dilihat.`, `Not sent yet: ${unsent.join(", ")}. Those reports can no longer be filled in, but can still be seen.`)
                : t("Semua laporan sudah dikirim. Isinya tetap bisa dilihat.", "Every report has been sent. They can still be seen.")
            }
            trigger={
              <Button tone="outline" icon="lock">
                {t("Tutup sekarang", "Close now")}
              </Button>
            }
          >
            <div className={styles.actions}>
              <ActionForm action={closeMonthAction.bind(null, period.key)} submit={t(`Tutup ${monthLabel(period, t)}`, `Close ${monthLabel(period, t)}`)} pending={t("Sedang menutup", "Closing")} />
              <SheetClose>
                <Button tone="quiet">{t("Batal", "Cancel")}</Button>
              </SheetClose>
            </div>
          </Sheet>
        </section>
      )}
    </div>
  );
}

function Reopen({ period, now }: { period: AdminPeriod; now: Date }) {
  const t = useT();
  return (
    <section>
      <h2 className={styles.heading}>{t("Buka lagi untuk semua kelompok", "Reopen for every kelompok")}</h2>
      <p className={styles.intro}>
        {t("Kelompok yang belum mengirim bisa mengisi lagi. Laporan yang sudah disetujui KI tetap terkunci. Untuk satu kelompok saja, ketuk namanya di daftar.", "Kelompok that have not sent their report can fill it in again. Reports the KI has approved stay locked. For one kelompok only, tap its name in the list.")}
      </p>
      <ActionForm
        action={reopenMonthAction.bind(null, period.key)}
        submit={t(`Buka lagi ${monthLabel(period, t)}`, `Reopen ${monthLabel(period, t)}`)}
        pending={t("Sedang membuka", "Opening")}
        icon="lock-open"
      >
        {period.closesByItself ? (
          <TextField
            label={t("Dibuka sampai", "Open until")}
            name="until"
            type="date"
            defaultValue={toInputs(new Date(now.getTime() + WEEK_MS), SYDNEY).date}
            min={toInputs(now, SYDNEY).date}
            hint={t("Sampai pukul 23.59 waktu Sydney, lalu tertutup sendiri.", "Until 23:59 Sydney time, then it closes by itself.")}
            required
          />
        ) : null}
      </ActionForm>
    </section>
  );
}
