import type { Metadata } from "next";
import { Papers } from "@/components/paper/paper";
import { MonthPicker } from "@/components/report/month-picker";
import { monthChoices } from "@/components/report/report-page";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PdfLink } from "@/components/ui/pdf-link";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { listDesa, openDesa } from "@/lib/data/desa-list";
import { listKelompokReports, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { STATE_LABEL } from "@/lib/labels";
import { PDF_FAILED } from "@/lib/pdf-response";
import { canViewDesa } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/time";
import { loadSheet } from "./load";
import { PhotoPages } from "./photo-pages";
import { ReportSheet } from "./report-sheet";

export async function generateMetadata({ params }: PageProps<"/laporan/[kelompok]/[bulan]/lembar">): Promise<Metadata> {
  const { report } = (await loadSheet(params, new Date())).sheet;
  return { title: `${report.kelompok.name}, ${report.period.label}` };
}

function heading(r: ReportView) {
  if (r.status === "approved") return "Laporan sudah disetujui KI";
  return r.state === "submitted" ? "Masih draf, menunggu persetujuan KI" : "Masih draf, belum disetujui KI";
}

/** The one-page report. What is on the papers here is also the PDF. */
export default async function SheetPage({ params, searchParams }: PageProps<"/laporan/[kelompok]/[bulan]/lembar">) {
  const now = new Date();
  const { viewer, sheet } = await loadSheet(params, now);
  const { report } = sheet;
  const { slug, name, timezone } = report.kelompok;
  const desa = canViewDesa(viewer) ? await openDesa(getDb(), viewer, { id: report.kelompok.desaId }) : null;
  const board = desa && routes.desaStatus(report.period.key, (await listDesa(getDb(), viewer)).length > 1 ? desa.slug : undefined);
  const shell = {
    left: desa?.name ?? "Laporan",
    back: board ?? routes.report(slug, report.period.key),
    right: (
      <MonthPicker
        current={report.period.key}
        months={monthChoices(await listKelompokReports(getDb(), viewer, report.kelompok.id, now)).map((m) => ({
          ...m,
          href: routes.sheet(slug, m.key),
        }))}
      />
    ),
    account: await getAccount(getDb(), viewer),
  };

  if (!report.figures) {
    return (
      <AppShell
        {...shell}
        title={`Laporan ${name} belum bisa dibuka`}
        lead={`${STATE_LABEL[report.state]}. Isinya bisa dilihat desa setelah KI menyetujui.`}
        footer={<ButtonLink href={board ?? routes.home}>Ke papan status</ButtonLink>}
      >
        <p>
          {report.progress.done} dari {report.progress.total} bagian sudah diisi.
        </p>
      </AppShell>
    );
  }

  const draft = report.status !== "approved";
  return (
    <AppShell
      {...shell}
      wide
      papers
      title={heading(report)}
      lead={
        report.approvedAt
          ? `Disetujui ${formatDateTime(report.approvedAt, timezone)} waktu setempat.`
          : "Lembar dan PDF bertanda draf sampai KI menyetujui."
      }
      aside={<PdfLink href={routes.sheetPdf(slug, report.period.key)} />}
    >
      {PDF_FAILED in (await searchParams) && <Warning title="PDF belum bisa dibuat">Coba unduh lagi sebentar lagi.</Warning>}
      <Papers>
        <ReportSheet sheet={sheet} figures={report.figures} draft={draft} />
        <PhotoPages report={report} draft={draft} />
      </Papers>
    </AppShell>
  );
}
