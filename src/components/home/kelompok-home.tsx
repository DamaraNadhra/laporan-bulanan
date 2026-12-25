import { AppShell } from "@/components/ui/app-shell";
import { ReportPage } from "@/components/report/report-page";
import { getAccount } from "@/lib/data/account";
import { listKelompokReports, type ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { KiHome } from "./ki-home";

/** The oldest month that is still open and not approved, otherwise the newest. */
function reportToShow(all: ReportView[], now: Date) {
  return all.find((r) => now < r.period.closesAt && r.status !== "approved") ?? all.at(-1);
}

export async function KelompokHome({ viewer }: { viewer: Viewer }) {
  if (viewer.kelompokId === null) throw new NotFoundError("Tidak ditemukan.");
  const now = new Date();
  const account = await getAccount(getDb(), viewer);
  const all = await listKelompokReports(getDb(), viewer, viewer.kelompokId, now);
  const report = reportToShow(all, now);
  if (!report) {
    return (
      <AppShell left={account.role} account={account} title="Belum ada bulan yang bisa diisi">
        <p>Laporan pertama akan muncul di sini saat bulannya dibuka.</p>
      </AppShell>
    );
  }
  if (viewer.role === "ki") return <KiHome account={account} all={all} shown={report} now={now} />;
  return <ReportPage viewer={viewer} account={account} report={report} all={all} now={now} isHome />;
}
