-- The first questions and answers. Admin changes them in the app, so later versions leave this table alone.
INSERT INTO "faq" ("sort_order", "question", "answer") VALUES
(0, 'Bagaimana cara mengisi laporan?', 'Di Beranda, tekan tombol hijau di bawah, misalnya “Mulai isi absensi”. Setiap bagian punya halamannya sendiri: absensi, infaq, sensus, pembangunan, kendala, dan usulan.

Isian tersimpan sendiri. Anda bisa berhenti kapan saja dan melanjutkannya nanti.'),
(1, 'Siapa saja yang bisa mengisi laporan?', 'Penerobos, KU, dan pengurus kelompok bisa mengisi laporan kelompoknya sendiri, juga bergantian dari HP masing-masing.

Hanya penerobos yang bisa mengirim laporan ke KI. KI tidak mengisi, tapi memeriksa dan menyetujui.'),
(2, 'Bagaimana kalau bulan ini tidak ada pembangunan, kendala, atau usulan?', 'Buka bagiannya, lalu centang “Tidak ada” di bawah isian. Bagian itu dihitung selesai.

Kalau dibiarkan kosong tanpa centang, bagian itu masih dianggap belum diisi.'),
(3, 'Untuk apa bagian “Laporan lainnya”?', 'Untuk menjawab pertanyaan khusus dari daerah atau pusat, kalau bulan itu ada.

Bagian ini boleh dikosongkan. Laporan tetap lengkap dan bisa dikirim, dan bagian ini tidak ikut tercetak.'),
(4, 'Apa arti “Coba cek lagi”?', 'Ada angka yang berubah jauh dari bulan lalu, atau persentase absensi yang kalau dijumlah jauh dari 100%.

Ini hanya pengingat. Kalau angkanya memang benar, tulis penjelasannya di catatan. Laporan tetap bisa dikirim.'),
(5, 'Bagaimana kalau internet terputus waktu mengisi?', 'Teruskan saja mengisi di halaman yang sudah terbuka. Isian disimpan dulu di perangkat Anda dan dikirim sendiri begitu tersambung lagi.

Sebelum mengirim ke KI, tunggu sampai tertulis “Tersimpan otomatis”.'),
(6, 'Bagaimana cara mengirim laporan?', 'Setelah enam bagian terisi, penerobos melihat tombol “Kirim ke KI” di halaman laporan.

Batas kirim tertulis di bagian atas halaman itu. Lewat batas, laporan ditandai terlambat, tapi masih bisa dikirim sampai bulannya ditutup.'),
(7, 'Apa yang dilakukan KI?', 'KI memeriksa laporan yang sudah dikirim, lalu menekan “Setujui” atau “Kembalikan”. Laporan yang dikembalikan disertai catatan tentang apa yang perlu diperbaiki.

Isi laporan baru terlihat oleh desa setelah KI menyetujui.'),
(8, 'Ada yang salah setelah laporan dikirim. Bagaimana memperbaikinya?', 'Penerobos membuka laporannya dan menekan “Perbaiki”. Ini bisa selama KI belum menyetujui, dan sebentar setelah KI menyetujui. Sisa waktunya tertulis di halaman laporan.

Setelah diperbaiki, kirim lagi supaya KI bisa menyetujuinya.'),
(9, 'Apa artinya kalau laporan terkunci?', 'KI sudah menyetujui dan waktu untuk memperbaiki sudah habis. Laporan masih bisa dilihat dan diunduh, tapi tidak bisa diubah.

Kalau ada yang salah, minta admin membukanya lagi. Setelah diperbaiki, laporan dikirim dan disetujui KI sekali lagi.'),
(10, 'Bagaimana mengunduh laporan sebagai PDF?', 'Buka laporannya, pilih “Lihat lembar laporan”, lalu tekan “Unduh PDF”. Sebelum KI menyetujui, PDF bertanda DRAF.

Setelah KI menyetujui, ada juga tombol “Kirim ke WhatsApp saya”. PDF dikirim ke nomor yang terdaftar di akun Anda. Kalau nomornya belum ada atau salah, minta admin memperbaikinya.

Kalau pengiriman WhatsApp sudah dinyalakan admin, penerobos dan KI juga menerima PDF itu begitu laporan disetujui.'),
(11, 'Bagaimana melihat laporan beberapa bulan sekaligus?', 'Di Beranda, pilih “Laporan beberapa bulan”. Anda bisa memilih kuartal, semester, sejak Januari, atau menentukan bulannya sendiri.

Hanya bulan yang sudah disetujui KI yang dihitung. Absensi dan infaq dijumlah. Sensus memakai bulan terakhir, karena orang yang sama dihitung lagi setiap bulan.'),
(12, 'Bagaimana menambahkan foto?', 'Di halaman laporan yang masih bisa diisi, cari bagian Foto, lalu tekan “Tambah foto”. Paling banyak 10 foto, masing-masing paling besar 10 MB. Tekan fotonya untuk menulis keterangan.

Setiap foto diperiksa otomatis. Foto yang ditolak tidak disimpan. Foto yang meragukan menunggu keputusan admin dulu.'),
(13, 'Di mana saya bisa membaca notulen?', 'Di Beranda, pilih “Notulen”. Kelompok bisa membaca notulen pleno desa-kelompok. Notulen musyawarah lainnya hanya terlihat oleh desa dan admin.

Notulen diunggah oleh desa atau admin.'),
(14, 'Bagaimana mengganti kata sandi?', 'Tekan gambar orang di kanan atas, lalu pilih “Ganti kata sandi”.'),
(15, 'Bagaimana kalau saya lupa kata sandi?', 'Minta admin membuatkan kata sandi baru.

Setelah 5 kali salah, Anda perlu menunggu 15 menit sebelum bisa mencoba lagi.');
