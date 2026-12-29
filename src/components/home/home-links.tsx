import { useT } from "#use-t";
import { Row, Rows } from "@/components/ui/rows";
import { routes } from "@/lib/routes";

/** The way to the reports over several months, the notulen, and the questions and answers from a home page. A desktop has them in its menu. */
export function HomeLinks({ periods }: { periods?: string }) {
  const t = useT();
  return (
    <Rows className="phone-only">
      {periods && <Row href={periods} icon="chart-column" name={t("Laporan beberapa bulan", "Report over several months")} detail={t("Kuartal, semester, sejak Januari, atau pilih sendiri", "Quarter, half-year, since January, or choose your own")} />}
      <Row href={routes.notulen} icon="file-text" name={t("Notulen", "Notulen")} detail={t("Hasil musyawarah dalam PDF", "Minutes of the musyawarah as PDFs")} />
      <Row href={routes.faq} icon="circle-question" name={t("Tanya jawab (FAQ)", "Questions and answers (FAQ)")} detail={t("Cara memakai aplikasi ini", "How to use this app")} />
    </Rows>
  );
}
