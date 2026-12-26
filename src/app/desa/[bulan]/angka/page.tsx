import type { Metadata } from "next";
import Link from "next/link";
import { DesaTable, COLUMNS } from "@/components/desa/desa-table";
import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { AppShell } from "@/components/ui/app-shell";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { ITEM_LABEL } from "@/lib/labels";
import { comparisonNotes, counted } from "@/lib/report/desa-cells";
import { formatPercent } from "@/lib/report/format";
import { BULLET_SECTIONS } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../load";
import styles from "./angka.module.css";

export const metadata: Metadata = { title: "Angka desa" };

const item = (key: keyof typeof ITEM_LABEL) => ({ item: ITEM_LABEL[key], icon: ITEM_ICON[key] });

const SHOWN = [
  { ...COLUMNS.hadir, ...item("absensi") },
  COLUMNS.terlambat,
  COLUMNS.izin,
  COLUMNS.tanpaKeterangan,
  { ...COLUMNS.infaq, ...item("infaq") },
  { ...COLUMNS.sensusTotal, ...item("sensus"), label: ITEM_LABEL.sensus, wide: true },
  ...BULLET_SECTIONS.map((section) => ({ ...COLUMNS.points(ITEM_LABEL[section], section), ...item(section) })),
];

/** Design A's "Papan desa: angka": approved figures side by side. */
export default async function DesaFiguresPage({ params, searchParams }: PageProps<"/desa/[bulan]/angka">) {
  const now = new Date();
  const { viewer, data, chosen, link } = await loadDesaMonth(params, searchParams, routes.desaFigures, now);
  const { period, totals } = data;
  const hadir = totals.absensi?.hadirPct;
  const infaq = totals.infaq?.infaqPct;
  return (
    <AppShell
      wide
      left={data.desa.name}
      back={viewer.level === "admin" ? routes.home : undefined}
      right={await desaMonthPicker(period, link(routes.desaFigures), now)}
      account={await getAccount(getDb(), viewer)}
      title={
        data.approved === 0
          ? `Belum ada angka ${period.label}`
          : `Hadir ${hadir == null ? "–" : formatPercent(hadir)}, infaq ${infaq == null ? "–" : formatPercent(infaq)}`
      }
      lead={
        data.approved === 0
          ? "Angka kelompok muncul di sini setelah KI-nya menyetujui laporan."
          : counted(data)
      }
      aside={<DesaTabs current="angka" month={period.key} desa={chosen} />}
    >
      <DesaTable
        many
        data={data}
        now={now}
        columns={SHOWN}
        action={({ report }) => (
          <Link className={styles.open} href={routes.sheet(report.kelompok.slug, period.key)} aria-label={`Buka laporan ${report.kelompok.name}`}>
            <Icon name="file-text" size={18} />
            Buka laporan
          </Link>
        )}
      />
      {comparisonNotes(data).map((note) => (
        <p key={note} className={styles.note}>
          {note}
        </p>
      ))}
    </AppShell>
  );
}
