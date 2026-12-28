import { Row, Rows } from "@/components/ui/rows";
import { routes } from "@/lib/routes";

/** The way to the reports over several months, the notulen, and the questions and answers from a home page. */
export function HomeLinks({ periods }: { periods?: string }) {
  return (
    <Rows>
      {periods && <Row href={periods} icon="chart-column" name="Laporan beberapa bulan" detail="Kuartal, semester, sejak Januari, atau pilih sendiri" />}
      <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Hasil musyawarah dalam PDF" />
      <Row href={routes.faq} icon="circle-question" name="Tanya jawab (FAQ)" detail="Cara memakai aplikasi ini" />
    </Rows>
  );
}
