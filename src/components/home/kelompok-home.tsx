import { getT } from "@/lib/language/server";
import { AppShell } from "@/components/ui/app-shell";
import { ReportPage } from "@/components/report/report-page";
import { getAccount } from "@/lib/data/account";
import { firstMonthText } from "@/lib/data/periods";
import { listKelompokReports } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { decides, type Viewer } from "@/lib/permissions";
import { reportToShow } from "@/lib/report/overview";
import { HomeLinks } from "./home-links";
import { KiHome } from "./ki-home";

export async function KelompokHome({ viewer }: { viewer: Viewer }) {
  const t = await getT();
  if (viewer.kelompokId === null) throw new NotFoundError();
  const now = new Date();
  const account = await getAccount(getDb(), viewer);
  const all = await listKelompokReports(getDb(), viewer, viewer.kelompokId, now);
  const report = reportToShow(all, now);
  if (!report) {
    return (
      <AppShell left={t(account.role)} account={account} title={t("Belum ada bulan yang bisa diisi", "No month can be filled in yet")} lead={await firstMonthText(getDb(), now, t)} leadIcon="calendar-clock">
        <HomeLinks />
      </AppShell>
    );
  }
  if (decides(viewer)) return <KiHome viewer={viewer} account={account} all={all} shown={report} now={now} />;
  return <ReportPage viewer={viewer} account={account} report={report} all={all} now={now} isHome />;
}
