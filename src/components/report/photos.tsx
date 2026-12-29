import { getT } from "@/lib/language/server";
import { PhotoField } from "@/components/photos/photo-field";
import { PhotoList } from "@/components/photos/photo-list";
import { listPhotos } from "@/lib/data/photos";
import type { ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { PHOTOS_ID } from "./report-list";
import styles from "./report.module.css";

/** The photos of a report, below the six items. `editable` is true while this person may add or remove them. */
export async function ReportPhotos({ viewer, report, editable }: { viewer: Viewer; report: ReportView; editable: boolean }) {
  const t = await getT();
  const photos = await listPhotos(getDb(), viewer, { kelompokId: report.kelompok.id, month: report.period });
  if (!editable && photos.length === 0) return null;
  return (
    <section id={PHOTOS_ID}>
      <h2 className={styles.heading}>{t("Foto", "Photos")}</h2>
      {editable ? <PhotoField address={{ kelompok: report.kelompok.slug, month: report.period.key }} photos={photos} /> : <PhotoList photos={photos} />}
    </section>
  );
}
