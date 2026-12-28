import type { DesaPeriod } from "@/lib/data/period-report";
import { changeFrom } from "@/lib/report/compare";
import { desaCoverage, desaCoverageText, desaSensusNotes, sumNote } from "@/lib/report/period";
import { monthIn, rangeLabel } from "@/lib/report/range";
import { comparePeriods, trendOf } from "@/lib/report/trend";
import { addMonths, monthLabel } from "@/lib/time";
import { DesaPaper } from "../../[bulan]/laporan/desa-sheet";

/** The desa on one page over several months: the same page as for one month, longer when the text needs it. */
export function DesaPeriodSheet({ data }: { data: DesaPeriod }) {
  const { name, range, rows, totals, sensus } = data;
  const { counted, expected } = desaCoverage(range, rows);
  const sources = rows.flatMap((row) => row.months.map(({ month, figures }) => ({ label: `${row.name}, ${monthIn(range, month)}`, figures })));
  return (
    <DesaPaper
      content={{
        name,
        period: rangeLabel(range),
        lead: desaCoverageText(range, rows),
        coverage: `${counted} dari ${expected} laporan`,
        totals,
        peopleOf: sensus ? monthLabel(sensus.month) : undefined,
        change: totals.sensus && sensus && changeFrom("sensus", totals.sensus.total, sensus.before, `${monthLabel(addMonths(range.from, -1))}, sebelum periode ini`),
        peopleNotes: sensus ? desaSensusNotes(range, sensus) : [],
        figuresNote: sumNote(rows, "laporan bulanan"),
        sources,
        trend: trendOf(range, rows),
        comparison: comparePeriods(rows),
        remarks: sources.flatMap(({ label, figures }) => (figures.absensiRemarks ? [{ text: figures.absensiRemarks, label }] : [])),
      }}
    />
  );
}
