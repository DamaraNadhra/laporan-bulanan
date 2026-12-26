import type { Metadata } from "next";
import { Papers } from "@/components/paper/paper";
import { PeriodPicker } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PdfLink } from "@/components/ui/pdf-link";
import { Warning } from "@/components/ui/warning";
import { PdfChoices } from "@/components/whatsapp/pdf-choices";
import { getAccount } from "@/lib/data/account";
import { chosenDesa, openDesa } from "@/lib/data/desa-list";
import { listKelompokReports, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { STATE_LABEL } from "@/lib/labels";
import { PDF_FAILED } from "@/lib/pdf-response";
import { canViewDesa } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/time";
import { periodChoice } from "../../periode/choice";
import { sendSheetAction } from "./actions";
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
  const board = desa && routes.desaStatus(report.period.key, await chosenDesa(getDb(), viewer, desa));
  const shell = {
    left: desa?.name ?? "Laporan",
    back: board ?? routes.report(slug, report.period.key),
    right: (
      <PeriodPicker current={report.period.key} choice={periodChoice(slug, await listKelompokReports(getDb(), viewer, report.kelompok.id, now), now)} />
    ),
    account: await getAccount(getDb(), viewer),
  };

  if (!report.figures) {
    return (
      <AppShell
        {...shell}
        title={`Laporan ${name} belum bisa dibuka`}
        lead={`${STATE_LABEL[report.state]}. Isinya bisa dilihat desa setelah KI menyetujui.`}
        footer={<ButtonLink href={board ?? routes.home}>Ke papan desa</ButtonLink>}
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
      aside={
        // A draft can be downloaded to check it, but is never sent.
        draft ? (
          <PdfLink href={routes.sheetPdf(slug, report.period.key)} />
        ) : (
          <PdfChoices href={routes.sheetPdf(slug, report.period.key)} send={shell.account.lock ? undefined : sendSheetAction.bind(null, slug, report.period.key)} />
        )
      }
    >
      {PDF_FAILED in (await searchParams) && <Warning title="PDF belum bisa dibuat">Coba unduh lagi sebentar lagi.</Warning>}
      <Papers>
        <ReportSheet sheet={sheet} figures={report.figures} draft={draft} />
        <PhotoPages viewer={viewer} report={report} draft={draft} />
      </Papers>
    </AppShell>
  );
}
