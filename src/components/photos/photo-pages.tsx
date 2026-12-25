import type { PhotoView } from "@/lib/data/photos";
import styles from "./photo-pages.module.css";

const PER_PAGE = 4;

/**
 * The A4 attachment after the one-page report, four photos to a page, on screen and in the PDF.
 * Only photos that passed the check. Nothing when there are none.
 */
export function PhotoPages({ photos, title }: { photos: PhotoView[]; /** `Sydney 2, Maret 2027` */ title: string }) {
  const shown = photos.filter((p) => p.state === "approved" && p.visible);
  const pages = Array.from({ length: Math.ceil(shown.length / PER_PAGE) }, (_, i) => shown.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  return pages.map((page, i) => (
    <section key={page[0]?.id} className={styles.page} aria-label={`Lampiran foto ${i + 1}`}>
      <header className={styles.header}>
        <h2>Lampiran foto</h2>
        <span>
          {title}
          {pages.length > 1 && `, ${i + 1} dari ${pages.length}`}
        </span>
      </header>
      <ul className={styles.photos} data-count={page.length}>
        {page.map((photo) => (
          <li key={photo.id}>
            <figure>
              {/* Not lazy: a PDF is printed without scrolling. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/foto/${photo.id}`} width={photo.width} height={photo.height} alt={photo.caption ?? "Foto laporan"} />
              {photo.caption && <figcaption>{photo.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
    </section>
  ));
}
