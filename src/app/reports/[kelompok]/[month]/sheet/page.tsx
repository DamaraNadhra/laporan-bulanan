import type { Translate } from "@/lib/language";
import { getT } from "@/lib/language/server";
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
import { listKelompokReports } from "@/lib/data/reports";
import type { SheetView } from "@/lib/data/sheet";
import { getDb } from "@/lib/db/client";
import { STATE_LABEL } from "@/lib/labels";
import { PDF_FAILED } from "@/lib/pdf-response";
import { canViewDesa } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { formatDateTime, monthLabel } from "@/lib/time";
import { periodChoice } from "../../period/choice";
import { sendSheetAction } from "./actions";
import { loadSheet } from "./load";
import { PhotoPages } from "./photo-pages";
import { ReportSheet } from "./report-sheet";

export async function generateMetadata({ params }: PageProps<"/reports/[kelompok]/[month]/sheet">): Promise<Metadata> {
  const t = await getT();
  const { report } = (await loadSheet(params, new Date())).sheet;
  return { title: `${report.kelompok.name}, ${monthLabel(report.period, t)}` };
}

function heading({ report: r, signed }: SheetView, t: Translate) {
  if (signed?.role === "wakil_ki") return t("Laporan sudah disetujui Wakil KI", "The Wakil KI has approved the report");
  if (r.status === "approved") return t("Laporan sudah disetujui KI", "The KI has approved the report");
  return r.state === "submitted" ? t("Masih draf, menunggu persetujuan KI", "Still a draft, waiting for the KI’s approval") : t("Masih draf, belum disetujui KI", "Still a draft, not approved by the KI");
}

/** The one-page report. What is on the papers here is also the PDF. */
export default async function SheetPage({ params, searchParams }: PageProps<"/reports/[kelompok]/[month]/sheet">) {
  const t = await getT();
  const now = new Date();
  const { viewer, sheet } = await loadSheet(params, now);
  const { report } = sheet;
  const { slug, name, timezone } = report.kelompok;
  const desa = canViewDesa(viewer) ? await openDesa(getDb(), viewer, { id: report.kelompok.desaId }) : null;
  const board = desa && routes.desaStatus(report.period.key, await chosenDesa(getDb(), viewer, desa));
  const shell = {
    left: desa?.name ?? t("Laporan", "Report"),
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
        title={t(`Laporan ${name} belum bisa dibuka`, `The ${name} report cannot be opened yet`)}
        lead={`${t(STATE_LABEL[report.state])}. ${t("Isinya bisa dilihat desa setelah KI menyetujui.", "The desa can see it once the KI has approved.")}`}
        footer={<ButtonLink href={board ?? routes.home}>{t("Ke papan desa", "To the desa board")}</ButtonLink>}
      >
        <p>{t(`${report.progress.done} dari ${report.progress.total} bagian sudah diisi.`, `${report.progress.done} of ${report.progress.total} parts are filled in.`)}</p>
      </AppShell>
    );
  }

  const draft = report.status !== "approved";
  return (
    <AppShell
      {...shell}
      wide
      papers
      title={heading(sheet, t)}
      lead={
        report.approvedAt
          ? t(`Disetujui ${formatDateTime(report.approvedAt, timezone, t)} waktu setempat.`, `Approved ${formatDateTime(report.approvedAt, timezone, t)} local time.`)
          : t("Lembar dan PDF bertanda draf sampai KI menyetujui.", "The sheet and the PDF are marked as a draft until the KI approves.")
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
      {PDF_FAILED in (await searchParams) && <Warning title={t("PDF belum bisa dibuat", "The PDF cannot be made yet")}>{t("Coba unduh lagi sebentar lagi.", "Try to download it again in a moment.")}</Warning>}
      <Papers>
        <ReportSheet sheet={sheet} figures={report.figures} draft={draft} />
        <PhotoPages viewer={viewer} report={report} draft={draft} />
      </Papers>
    </AppShell>
  );
}
