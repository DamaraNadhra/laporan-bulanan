import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listPhotosForReview, type ReviewPhoto } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import { canReviewPhotos } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/time";
import styles from "./foto.module.css";
import { ReviewCard } from "./review-card";

export const metadata: Metadata = { title: "Foto" };

const REASON = {
  gore: "Mungkin ada darah atau luka",
  explicit: "Mungkin ada ketelanjangan",
  unavailable: "Pemeriksaan otomatis tidak bisa berjalan",
};

const note = (p: ReviewPhoto, held: boolean) =>
  [
    held && p.reason && `${REASON[p.reason]}.`,
    p.waitsForKi && "Laporannya sudah disetujui KI tanpa foto ini. Foto baru masuk kalau laporan dibuka lagi dan disetujui lagi.",
  ]
    .filter(Boolean)
    .join(" ") || null;
const place = (p: ReviewPhoto) => `${p.kelompok.name}, ${p.month.label}`;
const time = (p: ReviewPhoto) => `${formatDateTime(p.uploadedAt, p.kelompok.timezone)} waktu setempat`;

export default async function PhotosPage() {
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
      left="Foto"
      back={routes.home}
      account={account}
      title={held.length ? `${held.length} foto menunggu keputusan Anda` : "Tidak ada foto yang menunggu"}
      lead="Foto yang meragukan ditahan di sini. Sebelum Anda terima, hanya Anda dan pengirimnya yang bisa melihat."
    >
      <div data-enter="each" className={styles.groups}>
        {held.length > 0 && (
          <ul className={styles.cards}>
            {held.map((p) => (
              <ReviewCard key={p.id} id={p.id} title={place(p)} detail={time(p)} reason={note(p, true)} held />
            ))}
          </ul>
        )}
        {approved.length > 0 && (
          <section>
            <h2 className={styles.heading}>Terakhir diterima</h2>
            <p className={styles.intro}>Pemeriksaan otomatis bisa keliru. Hapus dari sini kalau ada yang tidak pantas.</p>
            <ul className={styles.cards}>
              {approved.map((p) => (
                <ReviewCard key={p.id} id={p.id} title={place(p)} detail={time(p)} reason={note(p, false)} held={false} />
              ))}
            </ul>
          </section>
        )}
        {rejected.length > 0 && (
          <section>
            <h2 className={styles.heading}>Ditolak</h2>
            <p className={styles.intro}>Fotonya sudah dihapus. Yang tersisa hanya catatan ini.</p>
            <ul className={styles.rejected}>
              {rejected.map((p) => (
                <li key={p.id}>
                  <strong>{place(p)}</strong>
                  <span>
                    {p.reason && p.reason !== "unavailable" ? `${REASON[p.reason]}. ` : ""}
                    {time(p)}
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
