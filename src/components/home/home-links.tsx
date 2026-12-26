import { Row, Rows } from "@/components/ui/rows";
import { routes } from "@/lib/routes";

/** The way to the notulen and the questions and answers from a home page. */
export function HomeLinks() {
  return (
    <Rows>
      <Row href={routes.notulen} icon="file-text" name="Notulen" detail="Hasil musyawarah dalam PDF" />
      <Row href={routes.faq} icon="circle-question" name="Tanya jawab (FAQ)" detail="Cara memakai aplikasi ini" />
    </Rows>
  );
}
