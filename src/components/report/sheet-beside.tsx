import { ReportSheet } from "@/app/laporan/[kelompok]/[bulan]/lembar/report-sheet";
import { Papers } from "@/components/paper/paper";
import { getSheet } from "@/lib/data/sheet";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import type { Month } from "@/lib/time";
import styles from "./sheet-beside.module.css";

/** Desktop only: the sheet of a finished report, smaller, on its page. The sheet itself has a page of its own. */
export async function SheetBeside({ viewer, kelompokId, month, now }: { viewer: Viewer; kelompokId: number; month: Month; now: Date }) {
  const sheet = await getSheet(getDb(), viewer, { kelompokId, month }, now);
  if (!sheet.report.figures) return null;
  return (
    <div className={`desk-only ${styles.ground}`}>
      <div className={styles.sheet}>
        <Papers>
          <ReportSheet sheet={sheet} figures={sheet.report.figures} draft={sheet.report.status !== "approved"} />
        </Papers>
      </div>
    </div>
  );
}
