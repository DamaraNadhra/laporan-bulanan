import { useT } from "#use-t";
import { both } from "@/lib/language";
import clsx from "clsx";
import { Icon } from "@/components/ui/icons";
import type { PhotoView } from "@/lib/data/photos";
import { ITEM_LABEL } from "@/lib/labels";
import { routes } from "@/lib/routes";
import styles from "./photos.module.css";

const HELD = { held: both("Menunggu diperiksa admin", "Waiting for admin to check it"), checking: both("Sedang diperiksa", "Being checked"), late: both("Belum masuk laporan, KI belum melihatnya", "Not in the report yet, the KI has not seen it") };

/** A photo with its caption. One that is still held says so, and shows the picture only to those who may see it. */
export function PhotoTile({ photo, large = false }: { photo: PhotoView; large?: boolean }) {
  const t = useT();
  return (
    <figure data-appear className={clsx(styles.tile, large && styles.large)}>
      {photo.visible ? (
        // Served by our own route, which checks who asks. The image optimizer would keep copies outside that check.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={routes.photo(photo.id, !large)}
          width={photo.width}
          height={photo.height}
          alt={photo.caption ?? t(`Foto laporan, ${photo.name}`, `Report photo, ${photo.name}`)}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className={styles.hidden}>
          <Icon name="image" size={28} />
        </span>
      )}
      {(photo.caption || photo.item || photo.state !== "approved") && (
        <figcaption>
          {photo.state !== "approved" && (
            <span className={styles.held}>
              <Icon name="clock" size={16} /> {t(HELD[photo.state])}
            </span>
          )}
          {photo.item && <strong className={styles.item}>{t(ITEM_LABEL[photo.item])}</strong>}
          {photo.caption}
        </figcaption>
      )}
    </figure>
  );
}
