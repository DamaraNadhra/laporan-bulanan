import type { Metadata } from "next";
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
import { formatDateTime, parseMonthKey, SYDNEY } from "@/lib/time";
import { requireAdmin } from "../access";
import { setDefaultDeadlineAction, setFirstMonthAction } from "./actions";

export const metadata: Metadata = { title: "Bulan dan batas kirim" };

const when = (date: Date) => formatDateTime(date, SYDNEY);

function detail(p: AdminPeriod, now: Date) {
  if (now < p.opensAt) return `Belum dimulai. Batas kirim ${when(p.deadlineAt)}`;
  if (now >= p.closesAt) return `Ditutup ${when(p.closesAt)}`;
  if (now >= p.deadlineAt) return `Lewat batas, masih bisa diisi sampai ${when(p.closesAt)}`;
  return `Batas kirim ${when(p.deadlineAt)}`;
}

export default async function MonthsPage() {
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
      left="Bulan"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title="Bulan dan batas kirim"
      lead={current ? `Batas kirim ${current.label}: ${when(current.deadlineAt)} waktu Sydney.` : "Belum ada bulan yang dibuka."}
      leadIcon="calendar-clock"
    >
      <div className={styles.columns}>
        <section>
          <h2 className={styles.heading}>Pilih bulan untuk mengubahnya</h2>
          <Rows>
            {rows.map(({ p, all, arrived }) => (
              <Row key={p.id} href={routes.admin.month(p.key)} name={p.label} detail={detail(p, now)} end={all ? `${arrived}/${all}` : undefined} />
            ))}
          </Rows>
          <p className={styles.intro} style={{ marginTop: 12 }}>
            Angka di kanan: laporan yang sudah disetujui KI. Semua jam di sini waktu Sydney.
          </p>
        </section>
        <div className={styles.groups}>
          <section>
            <h2 className={styles.heading}>Batas kirim bawaan</h2>
            <p className={styles.intro}>Berlaku untuk bulan yang batas kirimnya belum pernah diubah sendiri.</p>
            <ActionForm action={setDefaultDeadlineAction} submit="Simpan batas bawaan" tone="outline">
              <div className={styles.pair}>
                <SelectField
                  label="Tanggal"
                  name="day"
                  required
                  defaultValue={String(settings.deadlineDay)}
                  options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                />
                <TextField label="Jam" name="time" type="time" defaultValue={settings.deadlineTime} required />
              </div>
              <p className={styles.derived}>Di bulan berikutnya, waktu Sydney.</p>
            </ActionForm>
          </section>
          <section>
            <h2 className={styles.heading}>Bulan pertama</h2>
            <p className={styles.intro}>Laporan sebelum bulan ini disembunyikan, tidak dihapus.</p>
            <ActionForm action={setFirstMonthAction} submit="Simpan bulan pertama" tone="outline">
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
