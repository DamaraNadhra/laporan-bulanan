import type { CSSProperties } from "react";
import { Paper } from "@/components/paper/paper";
import { listPhotos, type PhotoView } from "@/lib/data/photos";
import type { ReportView } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { ITEM_LABEL } from "@/lib/labels";
import type { Viewer } from "@/lib/permissions";
import { ALL_ITEMS } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import styles from "./photo-pages.module.css";

const PER_PAGE = 4;
/** Up to this width together, in heights, photos stand in one row: four upright ones, or two on their side. */
const ONE_ROW = 3.1;

const ratio = (p: PhotoView) => p.width / p.height;

/** The photos of one page in one or two rows, whichever shows them larger. */
function rowsOf(photos: PhotoView[]): PhotoView[][] {
  const width = photos.reduce((sum, p) => sum + ratio(p), 0);
  if (photos.length < 3 || width <= ONE_ROW) return [photos];
  const half = Math.ceil(photos.length / 2);
  return [photos.slice(0, half), photos.slice(half)];
}

/** The pages after the one-page report: its photos in the order of the items, four to a page. Photos still held for admin stay out. */
export async function PhotoPages({ viewer, report, draft }: { viewer: Viewer; report: ReportView; draft: boolean }) {
  const all = await listPhotos(getDb(), viewer, { kelompokId: report.kelompok.id, month: report.period });
  const place = (p: PhotoView) => (p.item ? ALL_ITEMS.indexOf(p.item) : ALL_ITEMS.length);
  const photos = all.filter((p) => p.state === "approved" && p.visible).sort((a, b) => place(a) - place(b));
  const pages = Array.from({ length: Math.ceil(photos.length / PER_PAGE) }, (_, i) => photos.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  return pages.map((page, i) => (
    <Paper
      key={page[0]?.id}
      title={pages.length > 1 ? `Foto ${report.kelompok.name}, ${i + 1} dari ${pages.length}` : `Foto ${report.kelompok.name}`}
      month={report.period.label}
      draft={draft}
    >
      <div className={styles.photos}>
        {rowsOf(page).map((row) => (
          <ul key={row[0]?.id} className={styles.row}>
            {row.map((photo) => (
              <li key={photo.id} style={{ "--ratio": ratio(photo) } as CSSProperties}>
                <figure>
                  {/* Not lazy: printing waits for the page's load event. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={routes.photo(photo.id)} width={photo.width} height={photo.height} alt={photo.caption ?? "Foto laporan"} />
                  {(photo.item || photo.caption) && (
                    <figcaption>
                      {photo.item && <strong>{ITEM_LABEL[photo.item].id}</strong>}
                      {photo.caption}
                    </figcaption>
                  )}
                </figure>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </Paper>
  ));
}
