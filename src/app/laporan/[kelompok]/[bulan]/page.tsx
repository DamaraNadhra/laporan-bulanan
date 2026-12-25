import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Tag, STATE_TONE } from "@/components/ui/tag";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getKelompok } from "@/lib/data/kelompok";
import { getReport } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { STATE_LABEL } from "@/lib/labels";
import type { Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { parseMonthKey } from "@/lib/time";

export const metadata: Metadata = { title: "Laporan" };

/** The report for this address, or a 404 when this person may not see it. */
async function load(viewer: Viewer, slug: string, key: string) {
  const month = parseMonthKey(key);
  if (!month) notFound();
  try {
    const { id } = await getKelompok(getDb(), viewer, { slug });
    return await getReport(getDb(), viewer, { kelompokId: id, month });
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** Placeholder: access control is final, the form, the KI review and the finished report replace the content. */
export default async function ReportPage({ params }: PageProps<"/laporan/[kelompok]/[bulan]">) {
  const { kelompok, bulan } = await params;
  const viewer = await requireViewer();
  const report = await load(viewer, kelompok, bulan);
  return (
    <AppShell
      left="Beranda"
      back={routes.home}
      right={report.period.label}
      account={await getAccount(getDb(), viewer)}
      title={`Laporan ${report.kelompok.name}`}
      hero={<ProgressDots progress={report.progress} />}
    >
      <Tag tone={STATE_TONE[report.state]}>{STATE_LABEL[report.state]}</Tag>
      <p style={{ marginTop: 16 }}>Isi laporan belum bisa dibuka di sini. Halaman ini sedang dibuat.</p>
    </AppShell>
  );
}
