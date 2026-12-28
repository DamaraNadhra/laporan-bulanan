import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Bulan" };

const when = (date: Date) => `${formatDateTime(date, SYDNEY)} waktu Sydney`;
const WEEK_MS = 7 * 86_400_000;

export default async function MonthPage({ params }: PageProps<"/admin/bulan/[bulan]">) {
  const viewer = await requireAdmin();
  const month = parseMonthKey((await params).bulan) ?? notFound();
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
      left="Bulan"
      back={routes.admin.months}
      account={await getAccount(db, viewer)}
      title={closed ? `${period.label} sudah ditutup` : period.label}
      lead={closed ? `Ditutup ${when(period.closesAt)}${period.closedByAdmin ? " oleh admin" : ""}.` : deadlineText(period.deadlineAt, now)}
      leadIcon={closed ? "lock" : "calendar-clock"}
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>
            {started ? `${arrived} dari ${reports.length} laporan sudah masuk` : "Bulan ini belum dimulai"}
          </h2>
          {started ? (
            <>
              <p className={styles.intro}>Ketuk satu kelompok untuk membuka lagi laporannya atau melihat riwayatnya.</p>
              <ReportRows reports={reports} desas={await listDesa(db, viewer)} />
            </>
          ) : (
            <p className={styles.intro}>Laporan bisa diisi mulai {when(period.opensAt)}. Batas kirimnya sudah bisa diatur.</p>
          )}
        </section>
        {closed ? <Reopen period={period} now={now} /> : <Open period={period} reports={reports} started={started} />}
      </div>
    </AppShell>
  );
}

function Open({ period, reports, started }: { period: AdminPeriod; reports: ReportView[]; started: boolean }) {
  const deadline = toInputs(period.deadlineAt, SYDNEY);
  const unsent = reports.filter((r) => r.status === "draft" || r.status === "returned").map((r) => r.kelompok.name);
  return (
    <div className={styles.groups}>
      <section>
        <h2 className={styles.heading}>Batas kirim</h2>
        <ActionForm action={setDeadlineAction.bind(null, period.key)} submit="Simpan batas kirim" saved="Batas kirim tersimpan">
          <div className={styles.pair}>
            <TextField key={deadline.date} label="Tanggal" name="date" type="date" defaultValue={deadline.date} required />
            <TextField key={deadline.time} label="Jam" name="time" type="time" defaultValue={deadline.time} required />
          </div>
          <p className={styles.derived}>
            Waktu Sydney. {period.isDefault ? "Ini masih batas kirim bawaan. " : ""}
            {!period.isFirst && `Saat batas ini lewat, ${monthLabel(addMonths(period, -1))} ditutup.`}
          </p>
        </ActionForm>
      </section>
      {started && (
        <section>
          <h2 className={styles.heading}>Tutup bulan ini</h2>
          <p className={styles.intro}>Kalau dibiarkan, bulan ini tertutup sendiri {when(period.closesAt)}.</p>
          <Sheet
            title={`Tutup ${period.label} sekarang?`}
            description={
              unsent.length
                ? `Belum dikirim: ${unsent.join(", ")}. Laporannya tidak bisa diisi lagi, tapi tetap bisa dilihat.`
                : "Semua laporan sudah dikirim. Isinya tetap bisa dilihat."
            }
            trigger={
              <Button tone="outline" icon="lock">
                Tutup sekarang
              </Button>
            }
          >
            <div className={styles.actions}>
              <ActionForm action={closeMonthAction.bind(null, period.key)} submit={`Tutup ${period.label}`} pending="Sedang menutup" />
              <SheetClose>
                <Button tone="quiet">Batal</Button>
              </SheetClose>
            </div>
          </Sheet>
        </section>
      )}
    </div>
  );
}

function Reopen({ period, now }: { period: AdminPeriod; now: Date }) {
  return (
    <section>
      <h2 className={styles.heading}>Buka lagi untuk semua kelompok</h2>
      <p className={styles.intro}>
        Kelompok yang belum mengirim bisa mengisi lagi. Laporan yang sudah disetujui KI tetap terkunci. Untuk satu kelompok saja, ketuk
        namanya di daftar.
      </p>
      <ActionForm
        action={reopenMonthAction.bind(null, period.key)}
        submit={`Buka lagi ${period.label}`}
        pending="Sedang membuka"
        icon="lock-open"
      >
        {period.closesByItself ? (
          <TextField
            label="Dibuka sampai"
            name="until"
            type="date"
            defaultValue={toInputs(new Date(now.getTime() + WEEK_MS), SYDNEY).date}
            min={toInputs(now, SYDNEY).date}
            hint="Sampai pukul 23.59 waktu Sydney, lalu tertutup sendiri."
            required
          />
        ) : null}
      </ActionForm>
    </section>
  );
}
