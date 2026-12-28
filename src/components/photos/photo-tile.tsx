import clsx from "clsx";
import { Icon } from "@/components/ui/icons";
import type { PhotoView } from "@/lib/data/photos";
import { ITEM_LABEL } from "@/lib/labels";
import styles from "./photos.module.css";

const HELD = { held: "Menunggu diperiksa admin", checking: "Sedang diperiksa", late: "Belum masuk laporan, KI belum melihatnya", approved: "" };

/** A photo with its caption. One that is still held says so, and shows the picture only to those who may see it. */
export function PhotoTile({ photo, large = false }: { photo: PhotoView; large?: boolean }) {
  return (
    <figure data-appear className={clsx(styles.tile, large && styles.large)}>
      {photo.visible ? (
        // Served by our own route, which checks who asks. The image optimizer would keep copies outside that check.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/foto/${photo.id}${large ? "" : "?kecil=1"}`}
          width={photo.width}
          height={photo.height}
          alt={photo.caption ?? `Foto laporan, ${photo.name}`}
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
              <Icon name="clock" size={16} /> {HELD[photo.state]}
            </span>
          )}
          {photo.item && <strong className={styles.item}>{ITEM_LABEL[photo.item]}</strong>}
          {photo.caption}
        </figcaption>
      )}
    </figure>
  );
}
