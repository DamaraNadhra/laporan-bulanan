import type { PhotoView } from "@/lib/data/photos";
import { routes } from "@/lib/routes";
import { PhotoTile } from "./photo-tile";
import styles from "./photos.module.css";

/** Photos to look at: the KI's review and a report that can no longer be edited. Each opens at full size. Nothing when there are none. */
export function PhotoList({ photos }: { photos: PhotoView[] }) {
  if (!photos.length) return null;
  return (
    <ul className={styles.grid}>
      {photos.map((photo) => (
        <li key={photo.id}>
          {photo.visible ? (
            <a className={styles.open} href={routes.photo(photo.id)} target="_blank" rel="noreferrer">
              <PhotoTile photo={photo} />
            </a>
          ) : (
            <PhotoTile photo={photo} />
          )}
        </li>
      ))}
    </ul>
  );
}
