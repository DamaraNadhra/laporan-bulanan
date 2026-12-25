import { Row, Rows } from "@/components/ui/rows";
import { routes } from "@/lib/routes";

/** The way to the notulen from a home page. */
export function NotulenLink() {
  return (
    <Rows>
      <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Hasil musyawarah dalam PDF" />
    </Rows>
  );
}
