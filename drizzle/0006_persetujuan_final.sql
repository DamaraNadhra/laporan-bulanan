ALTER TABLE "reports" DROP CONSTRAINT "reports_approved_complete";--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_approved_complete" CHECK ("reports"."status" <> 'approved' or "reports"."approved_at" is not null);--> statement-breakpoint
-- How long a report could still be changed after the KI approved it. It is final now.
DELETE FROM "settings" WHERE "key" = 'graceMinutes';--> statement-breakpoint
-- The same words as on the report, and what the KI approves is final. An answer that admin has changed stays as it is.
UPDATE "faq" SET "answer" = 'Di Beranda, tekan tombol hijau di bawah, misalnya “Mulai isi absensi”. Setiap bagian punya halamannya sendiri: absensi, infaq, sensus, update pembangunan, kendala, dan usulan / pertanyaan.

Isian tersimpan sendiri. Anda bisa berhenti kapan saja dan melanjutkannya nanti.' WHERE "question" = 'Bagaimana cara mengisi laporan?' AND "answer" = 'Di Beranda, tekan tombol hijau di bawah, misalnya “Mulai isi absensi”. Setiap bagian punya halamannya sendiri: absensi, infaq, sensus, pembangunan, kendala, dan usulan.

Isian tersimpan sendiri. Anda bisa berhenti kapan saja dan melanjutkannya nanti.';--> statement-breakpoint
UPDATE "faq" SET "answer" = 'Buka bagiannya, lalu centang “Belum ada” di bawah isian. Bagian itu dihitung selesai.

Kalau dibiarkan kosong tanpa centang, bagian itu masih dianggap belum diisi.' WHERE "question" = 'Bagaimana kalau bulan ini tidak ada pembangunan, kendala, atau usulan?' AND "answer" = 'Buka bagiannya, lalu centang “Tidak ada” di bawah isian. Bagian itu dihitung selesai.

Kalau dibiarkan kosong tanpa centang, bagian itu masih dianggap belum diisi.';--> statement-breakpoint
UPDATE "faq" SET "answer" = 'Selama KI belum menyetujui, penerobos membuka laporannya dan menekan “Perbaiki”. Setelah diperbaiki, kirim lagi ke KI.

Setelah KI menyetujui, laporan langsung terkunci dan hanya admin yang bisa membukanya lagi. Laporan yang dibuka lagi dikirim ke KI sekali lagi.' WHERE "question" = 'Ada yang salah setelah laporan dikirim. Bagaimana memperbaikinya?' AND "answer" = 'Penerobos membuka laporannya dan menekan “Perbaiki”. Ini bisa selama KI belum menyetujui, dan sebentar setelah KI menyetujui. Sisa waktunya tertulis di halaman laporan.

Setelah diperbaiki, kirim lagi supaya KI bisa menyetujuinya.';--> statement-breakpoint
UPDATE "faq" SET "answer" = 'KI sudah menyetujui laporan ini. Laporan masih bisa dilihat dan diunduh, tapi tidak bisa diubah.

Kalau ada yang salah, minta admin membukanya lagi. Setelah diperbaiki, laporan dikirim dan disetujui KI sekali lagi.

Lain halnya kalau tertulis “Sistem sedang dikunci admin”. Itu berlaku untuk semua orang dan hanya sementara: laporan dan PDF tetap bisa dilihat, tapi belum ada yang bisa mengisi, mengirim, atau menyetujui.' WHERE "question" = 'Apa artinya kalau laporan terkunci?' AND "answer" = 'KI sudah menyetujui dan waktu untuk memperbaiki sudah habis. Laporan masih bisa dilihat dan diunduh, tapi tidak bisa diubah.

Kalau ada yang salah, minta admin membukanya lagi. Setelah diperbaiki, laporan dikirim dan disetujui KI sekali lagi.

Lain halnya kalau tertulis “Sistem sedang dikunci admin”. Itu berlaku untuk semua orang dan hanya sementara: laporan dan PDF tetap bisa dilihat, tapi belum ada yang bisa mengisi, mengirim, atau menyetujui.';
