import { getT, titled } from "@/lib/language/server";
import { both, type Translate } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { TextField } from "@/components/ui/field";
import { MonthFields } from "@/components/ui/month-fields";
import { Row, Rows } from "@/components/ui/rows";
import { SelectField } from "@/components/ui/select-field";
import { getAccount } from "@/lib/data/account";
import { currentPeriod, listAdminPeriods, type AdminPeriod } from "@/lib/data/periods";
import { listReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { formatDateTime, parseMonthKey, SYDNEY, monthLabel } from "@/lib/time";
import { requireAdmin } from "../access";
import { setDefaultDeadlineAction, setFirstMonthAction } from "./actions";

export const generateMetadata = titled(both("Bulan dan batas kirim", "Months and deadlines"));

const when = (date: Date, t: Translate) => formatDateTime(date, SYDNEY, t);

function detail(p: AdminPeriod, now: Date, t: Translate) {
  if (now < p.opensAt) return t(`Belum dimulai. Batas kirim ${when(p.deadlineAt, t)}`, `Not started yet. Deadline ${when(p.deadlineAt, t)}`);
  if (now >= p.closesAt) return t(`Ditutup ${when(p.closesAt, t)}`, `Closed ${when(p.closesAt, t)}`);
  if (now >= p.deadlineAt) return t(`Lewat batas, masih bisa diisi sampai ${when(p.closesAt, t)}`, `Past the deadline, can still be filled in until ${when(p.closesAt, t)}`);
  return t(`Batas kirim ${when(p.deadlineAt, t)}`, `Deadline ${when(p.deadlineAt, t)}`);
}

export default async function MonthsPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const now = new Date();
  const settings = await getSettings(db);
  const months = await listAdminPeriods(db, viewer, now);
  const current = await currentPeriod(db, now);
  const first = parseMonthKey(settings.firstMonth) ?? { year: now.getFullYear(), month: 1 };
  const thisYear = now.getFullYear();
  const rows = await Promise.all(
    months.map(async (p) => {
      const reports = now < p.opensAt ? [] : await listReports(db, viewer, p, now);
      return { p, all: reports.length, arrived: reports.filter((r) => r.status === "approved").length };
    }),
  );
  return (
    <AppShell
      wide
      left={t("Bulan", "Months")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={t("Bulan dan batas kirim", "Months and deadlines")}
      lead={current ? t(`Batas kirim ${monthLabel(current, t)}: ${when(current.deadlineAt, t)} waktu Sydney.`, `Deadline for ${monthLabel(current, t)}: ${when(current.deadlineAt, t)} Sydney time.`) : t("Belum ada bulan yang dibuka.", "No month is open yet.")}
      leadIcon="calendar-clock"
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>{t("Pilih bulan untuk mengubahnya", "Choose a month to change it")}</h2>
          <Rows>
            {rows.map(({ p, all, arrived }) => (
              <Row key={p.id} href={routes.admin.month(p.key)} name={monthLabel(p, t)} detail={detail(p, now, t)} end={all ? `${arrived}/${all}` : undefined} />
            ))}
          </Rows>
          <p className={styles.intro} style={{ marginTop: 12 }}>
            {t("Angka di kanan: laporan yang sudah disetujui KI. Semua jam di sini waktu Sydney.", "The number on the right: reports the KI has approved. All times here are Sydney time.")}
          </p>
        </section>
        <div className={styles.groups}>
          <section>
            <h2 className={styles.heading}>{t("Batas kirim bawaan", "Default deadline")}</h2>
            <p className={styles.intro}>{t("Berlaku untuk bulan yang batas kirimnya belum pernah diubah sendiri.", "Applies to months whose own deadline was never changed.")}</p>
            <ActionForm action={setDefaultDeadlineAction} submit={t("Simpan batas bawaan", "Save default deadline")} tone="outline">
              <div className={styles.pair}>
                <SelectField
                  label={t("Tanggal", "Date")}
                  name="day"
                  required
                  defaultValue={String(settings.deadlineDay)}
                  options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                />
                <TextField label={t("Jam", "Time")} name="time" type="time" defaultValue={settings.deadlineTime} required />
              </div>
              <p className={styles.derived}>{t("Di bulan berikutnya, waktu Sydney.", "In the month after, Sydney time.")}</p>
            </ActionForm>
          </section>
          <section>
            <h2 className={styles.heading}>{t("Bulan pertama", "First month")}</h2>
            <p className={styles.intro}>{t("Laporan sebelum bulan ini disembunyikan, tidak dihapus.", "Reports from before this month are hidden, not deleted.")}</p>
            <ActionForm action={setFirstMonthAction} submit={t("Simpan bulan pertama", "Save first month")} tone="outline">
              <MonthFields
                {...first}
                years={[...new Set([first.year, thisYear - 1, thisYear, thisYear + 1])].sort((a, b) => a - b)}
              />
            </ActionForm>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
