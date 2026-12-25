import type { CSSProperties } from "react";
import { requireViewer } from "@/lib/auth/current";
import { Paper } from "@/components/paper/paper";
import { listPhotos } from "@/lib/data/photos";
import type { ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import styles from "./photo-pages.module.css";

const PER_PAGE = 4;

/** The pages after the one-page report: its photos, four to a page. Photos still held for admin stay out. */
export async function PhotoPages({ report, draft }: { report: ReportView; draft: boolean }) {
  const viewer = await requireViewer();
  const all = await listPhotos(getDb(), viewer, { kelompokId: report.kelompok.id, month: report.period });
  const photos = all.filter((p) => p.state === "approved" && p.visible);
  const pages = Array.from({ length: Math.ceil(photos.length / PER_PAGE) }, (_, i) => photos.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  return pages.map((page, i) => (
    <Paper
      key={page[0]?.id}
      title={pages.length > 1 ? `Foto ${report.kelompok.name}, ${i + 1} dari ${pages.length}` : `Foto ${report.kelompok.name}`}
      month={report.period.label}
      draft={draft}
    >
      <ul className={styles.photos} data-count={page.length}>
        {page.map((photo) => (
          <li key={photo.id}>
            <figure>
              {/* Not lazy: printing waits for the page's load event. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/foto/${photo.id}`} width={photo.width} height={photo.height} alt={photo.caption ?? "Foto laporan"} style={{ "--ratio": photo.width / photo.height } as CSSProperties} />
              {photo.caption && <figcaption>{photo.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
    </Paper>
  ));
}
