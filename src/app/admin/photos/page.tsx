import { getT, titled } from "@/lib/language/server";
import { both, plural, type Translate } from "@/lib/language";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listPhotosForReview, type ReviewPhoto } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import { canReviewPhotos } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { formatDateTime, monthLabel } from "@/lib/time";
import styles from "./photos.module.css";
import { ReviewCard } from "./review-card";

export const generateMetadata = titled(both("Foto", "Photos"));

const REASON = {
  gore: both("Mungkin ada darah atau luka", "May show blood or a wound"),
  explicit: both("Mungkin ada ketelanjangan", "May show nudity"),
  unavailable: both("Pemeriksaan otomatis tidak bisa berjalan", "The automatic check could not run"),
};

const note = (p: ReviewPhoto, held: boolean, t: Translate) =>
  [
    held && p.reason && `${t(REASON[p.reason])}.`,
    p.waitsForKi && t("Laporannya sudah disetujui KI tanpa foto ini. Foto baru masuk kalau laporan dibuka lagi dan disetujui lagi.", "The KI already approved the report without this photo. It only joins the report once that is reopened and approved again."),
  ]
    .filter(Boolean)
    .join(" ") || null;
const place = (p: ReviewPhoto, t: Translate) => `${p.kelompok.name}, ${monthLabel(p.month, t)}`;
const time = (p: ReviewPhoto, t: Translate) => `${formatDateTime(p.uploadedAt, p.kelompok.timezone, t)} ${t("waktu setempat", "local time")}`;

export default async function PhotosPage() {
  const t = await getT();
  const viewer = await requireViewer();
  if (!canReviewPhotos(viewer)) notFound();
  const db = getDb();
  const [held, approved, rejected, account] = await Promise.all([
    listPhotosForReview(db, viewer, "held"),
    listPhotosForReview(db, viewer, "approved", 12),
    listPhotosForReview(db, viewer, "rejected", 20),
    getAccount(db, viewer),
  ]);
  return (
    <AppShell
      left={t("Foto", "Photos")}
      back={routes.home}
      account={account}
      title={held.length ? t(`${held.length} foto menunggu keputusan Anda`, `${plural(held.length, "photo is", "photos are")} waiting for your decision`) : t("Tidak ada foto yang menunggu", "No photos are waiting")}
      lead={t("Foto yang meragukan ditahan di sini. Sebelum Anda terima, hanya Anda dan pengirimnya yang bisa melihat.", "Doubtful photos are held here. Until you accept them, only you and the sender can see them.")}
    >
      <div data-enter="each" className={styles.groups}>
        {held.length > 0 && (
          <ul className={styles.cards}>
            {held.map((p) => (
              <ReviewCard key={p.id} id={p.id} title={place(p, t)} detail={time(p, t)} reason={note(p, true, t)} held />
            ))}
          </ul>
        )}
        {approved.length > 0 && (
          <section>
            <h2 className={styles.heading}>{t("Terakhir diterima", "Accepted lately")}</h2>
            <p className={styles.intro}>{t("Pemeriksaan otomatis bisa keliru. Hapus dari sini kalau ada yang tidak pantas.", "The automatic check can be wrong. Delete anything here that is not proper.")}</p>
            <ul className={styles.cards}>
              {approved.map((p) => (
                <ReviewCard key={p.id} id={p.id} title={place(p, t)} detail={time(p, t)} reason={note(p, false, t)} held={false} />
              ))}
            </ul>
          </section>
        )}
        {rejected.length > 0 && (
          <section>
            <h2 className={styles.heading}>{t("Ditolak", "Refused")}</h2>
            <p className={styles.intro}>{t("Fotonya sudah dihapus. Yang tersisa hanya catatan ini.", "These photos have been deleted. Only this record is left.")}</p>
            <ul className={styles.rejected}>
              {rejected.map((p) => (
                <li key={p.id}>
                  <strong>{place(p, t)}</strong>
                  <span>
                    {p.reason && p.reason !== "unavailable" ? `${t(REASON[p.reason])}. ` : ""}
                    {time(p, t)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
