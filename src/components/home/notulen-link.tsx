import { Row, Rows } from "@/components/ui/rows";
import { routes } from "@/lib/routes";

/** The way to the notulen from a home page. With `periods`, also to the reports over several months. */
export function NotulenLink({ periods }: { periods?: string }) {
  return (
    <Rows>
      {periods && <Row href={periods} icon="chart-column" name="Laporan beberapa bulan" detail="Kuartal, semester, sejak Januari, atau pilih sendiri" />}
      <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Hasil musyawarah dalam PDF" />
    </Rows>
  );
}
