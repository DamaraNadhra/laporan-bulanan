# WhatsApp

[English below](#english)

## Panduan singkat

Aplikasi mengirim tautan, PDF laporan, dan pengingat dari satu nomor WhatsApp. Pakai nomor khusus, bukan nomor pribadi. Cara ini tidak resmi dari WhatsApp, jadi nomornya bisa diblokir. Risikonya lebih kecil kalau tiap penerobos dan KI menyimpan nomor itu dan menyapanya sekali.

### Menyambungkan nomor

1. Masuk sebagai admin, buka **WhatsApp**, **Nomor**, lalu tekan **Sambungkan nomor**.
2. Di HP dengan nomor khusus itu, buka WhatsApp, **Perangkat tertaut**, **Tautkan perangkat**.
3. Pindai kode di layar. Kodenya berganti sendiri. Kalau terlambat, tekan **Sambungkan lagi**.
4. HP itu harus tetap aktif. Buka WhatsApp di sana paling tidak dua minggu sekali.

### Menyalakan notifikasi

1. Isi nomor HP di akun penerobos, KI, Wakil KI, dan admin. Yang belum punya nomor disebut di halaman Notifikasi.
2. Buka **WhatsApp**, **Notifikasi**, lalu tekan **Nyalakan notifikasi**. Aplikasi menyebut dulu berapa orang yang akan menerima pesan.
3. Kirim **Pesan uji** ke nomor Anda sendiri. Selama notifikasi mati, pesan uji juga hanya dicatat.

Selama notifikasi mati, pesan hanya dicatat. Pesan yang tercatat sebelum dinyalakan tidak dikirim belakangan.

### Bahasa pesan

Tiap pesan, juga jawaban bot, memakai bahasa yang dipilih penerimanya dengan tombol bendera di aplikasi. Yang belum pernah memilih, dan nomor yang tidak terdaftar, mendapat bahasa Indonesia. Di grup, bot memakai bahasa orang yang bertanya. Ganti bahasa berlaku untuk pesan yang dibuat setelahnya. Laporan dan PDF-nya selalu berbahasa Indonesia.

### Memilih pesan

Di **WhatsApp**, **Notifikasi** ada satu sakelar untuk tiap pesan. Semuanya menyala sampai admin mematikannya.

- Pesan yang dimatikan tetap dicatat, dengan alasannya, dan tidak dikirim belakangan.
- **Nyalakan notifikasi** di atas menang dari semuanya. Selama notifikasi mati, tidak ada pesan yang keluar, juga kode kata sandi.
- Kode kata sandi dan kabarnya tidak punya sakelar sendiri, karena orangnya memintanya atau harus tahu.
- Di **Buka lagi** (admin) dan **Kembalikan** (KI) ada sakelar **Beri tahu penerobos lewat WhatsApp** untuk satu kali itu saja.

### Yang dikirim

| Kapan | Kepada |
| --- | --- |
| Laporan dikirim ke KI | KI |
| Laporan diteruskan ke Wakil KI | Wakil KI yang dipilih |
| Laporan disetujui, dengan **PDF laporannya** | Penerobos, KI, dan Wakil KI yang memegang laporan |
| Laporan disetujui, supaya diperiksa admin, tanpa PDF | Admin |
| Laporan dikembalikan, atau dibuka lagi oleh admin | Penerobos |
| Laporan dikembalikan oleh Wakil KI | KI |
| Laporan belum dikirim: 3 hari sebelum batas, 1 hari sebelum, dan hari terakhir | Penerobos |
| Laporan belum dikirim: tembusan pengingat 3 hari sebelum batas | KI |
| Laporan menunggu 24 jam, dan pada hari terakhir | Yang memegang laporan: KI, atau Wakil KI yang menerimanya |
| Seseorang menekan **Kirim ke WhatsApp saya** di lembar laporan atau laporan desa, juga untuk beberapa bulan | Orang itu sendiri |
| Seseorang menekan **Lupa kata sandi?** di halaman masuk: kode 6 angka, lalu kabar bahwa kata sandinya sudah diganti | Nomor di akun itu |

Kalau KI berhalangan, penerobos mana pun bisa meneruskan laporan ke Wakil KI, sesuai urutan. Wakil KI baru bisa menyetujui atau mengembalikan setelah laporan diteruskan ke dia, dan KI tetap bisa. Yang lebih dulu memutuskan yang berlaku, lalu pesan yang masih menunggu untuk yang lain batal. Akun desa tidak mendapat pesan tentang laporan.

Pengingat keluar pukul 09.00 waktu setempat. Tidak ada pesan antara pukul 20.00 dan 08.00, juga yang diminta sendiri, kecuali kode kata sandi dan kabarnya. Dua pesan itu juga tetap keluar selama sistem dikunci. Teksnya status dan tautan, tanpa angka laporan. Angka hanya ada di PDF.

### PDF laporan

- Hanya laporan yang sudah disetujui KI. PDF-nya sama dengan **Unduh PDF**, termasuk tanda tangan KI, dan halaman foto kalau ada.
- PDF hanya dikirim ke nomor yang terdaftar di akun, dan hanya kalau orangnya masih boleh membuka laporan itu saat pesan dikirim.
- Kalau admin membuka lagi laporan dan KI menyetujuinya lagi, PDF baru dikirim dan pesannya bilang bahwa PDF ini menggantikan yang sebelumnya. PDF lama tetap ada di HP penerima.
- PDF tidak disimpan di server dan tidak punya alamat. Setelah sampai di WhatsApp, penerima bisa meneruskannya ke siapa saja.
- Yang tidak punya nomor HP di akun tidak dapat PDF. Laporannya tetap bisa dibuka dan diunduh di aplikasi.

### Bot yang menjawab pertanyaan

Bot menjawab lewat nomor yang sama: siapa yang sudah kirim laporan, sampai mana sebuah laporan, dan PDF laporan yang sudah disetujui. Isi laporan tidak pernah dijawab. Bot tidak bergantung pada notifikasi: salah satunya bisa menyala sendiri.

Menyalakannya, sebaiknya dengan satu grup uji dulu:

Nyalakan pertama kali saat HP dengan nomor itu ada di dekat Anda. Kalau setelah itu nomornya tidak tersambung lagi di halaman **WhatsApp**, pindai kodenya sekali lagi.

1. Minta pengelola server memasang kunci AI dengan batas biaya (bagian Inggris, **The bot**).
2. Dari HP, masukkan nomor pengirim ke grup.
3. Buka **WhatsApp**, **Bot**, lalu nyalakan **Bot WhatsApp**. WhatsApp tersambung ulang, paling lama semenit.
4. Nyalakan grupnya. Kalau belum ada di daftar, tekan **Perbarui daftar grup**.
5. Tandai nomor itu di grup, misalnya: "@nomor siapa yang sudah kirim laporan bulan ini?"

**Pesan pribadi** punya sakelar sendiri. Mematikan **Bot WhatsApp** langsung menghentikan semuanya, dan pilihan grupnya tetap tersimpan.

| Yang bertanya | Status | PDF |
| --- | --- | --- |
| Pengurus kelompok | Kelompoknya sendiri, dan status singkat kelompok lain di desanya | Kelompoknya sendiri |
| Pengurus desa | Semua kelompok di desanya | Semua kelompok di desanya |
| Admin | Semua | Semua |
| Nomor yang tidak terdaftar, diblokir, atau dipakai dua akun dengan hak berbeda | Tidak ada | Tidak ada |

- Di grup, bot hanya menjawab kalau ditandai atau pesannya dibalas. Pesan lain tidak dibaca lebih jauh dan tidak disimpan.
- PDF dikirim ke tempat orang memintanya. **Di grup, semua anggota melihatnya.** Pengurus desa dan admin sebaiknya meminta PDF lewat pesan pribadi.
- Ucapan seperti "siap" atau "makasih" tidak dijawab. Salam dijawab dengan contoh pertanyaan.
- Tiap pertanyaan berdiri sendiri. "Kalau bulan lalu?" tidak dipahami tanpa pertanyaan sebelumnya.
- Batasnya 15 pertanyaan per jam dan 40 per hari untuk satu orang, dan 8 PDF per jam.
- Pesan yang lebih tua dari lima menit tidak dijawab, misalnya setelah server mati.

### Lupa kata sandi

1. Di halaman masuk, orangnya menekan **Lupa kata sandi?** dan menulis user ID atau nomor HP.
2. Kode 6 angka dikirim ke nomor di akunnya. Kode berlaku 10 menit, sekali pakai, dan paling banyak 5 kali salah. Kode baru membatalkan yang lama.
3. Ia menulis kodenya, membuat kata sandi baru, dan langsung masuk. Perangkat lain keluar dari akun itu.

- Layarnya selalu sama, juga kalau akunnya tidak ada, supaya orang lain tidak bisa mencari tahu siapa yang punya akun.
- Yang tidak mendapat kode: akun tanpa nomor HP, akun yang diblokir atau dikeluarkan, dan akun admin. Buatkan kata sandi baru di **Akun**. Kata sandi admin diatur ulang oleh admin lain atau di server.
- Batasnya untuk satu nomor: 3 kode per jam dan 6 per hari. Untuk seluruh aplikasi: 20 per jam dan 60 per hari. Kalau batas ini tercapai, layarnya tidak mengatakannya. Tunggu, atau buatkan kata sandi baru.
- Di catatan pesan tertulis bahwa kode dikirim, tapi kodenya tidak. Kode tidak bisa dikirim lagi dari sana. Orangnya meminta yang baru.
- Selama notifikasi mati atau nomornya tidak tersambung, halaman itu menyuruh orang minta ke admin.

### Kalau sambungan terputus

1. Buka **WhatsApp**, **Nomor**. Kalau tertulis **Nomor terputus** atau **Nomor belum tersambung**, tekan tombol sambungkan dan pindai kodenya lagi.
2. Kalau tertulis **Server WhatsApp tidak menjawab**, minta pengelola server memeriksa kontainer `waha`.
3. Pesan menunggu paling lama sehari, lalu ditandai **Gagal**. Buka pesannya dan tekan **Kirim lagi**.
4. **PDF-nya tidak bisa dibuat** artinya PDF gagal tiga kali. Coba **Unduh PDF** di lembar laporannya. Kalau itu bisa, tekan **Kirim lagi**.
5. **Tidak pasti** artinya WhatsApp tidak menjawab dan pesannya mungkin sudah sampai. Cek dulu di HP, baru kirim lagi kalau memang belum ada.

## English

The app sends links, report PDFs and reminders from one WhatsApp number. Use a separate number, not a personal one. This is not WhatsApp's official service, so the number can be banned. The risk is lower when each penerobos and KI saves the number and writes to it once.

### Set up the server

A rented server already has all of this: see [deploy.md](deploy.md). On your own computer:

1. Put these in `.env` beside `docker-compose.yml`:

   ```bash
   WAHA_API_KEY=   # openssl rand -hex 24
   APP_URL=        # the address people open, such as https://laporan.example
   ```

2. Start the app together with WhatsApp: `docker compose --profile whatsapp up -d`. On Apple Silicon also set `WAHA_IMAGE=devlikeapro/waha:gows-arm`.

- WAHA listens on 127.0.0.1 and inside Docker only. Never publish its port: whoever reaches it with the key can read and send messages.
- The link lives in the `waha-sessions` volume and survives restarts. Never run two containers on the same sessions, and never copy the volume to a second running server.
- The scheduler runs inside the app, so no cron or paid service is needed. Several copies of the app may run; each message still goes out once. The app has to stay running, so do not use hosting that sleeps.
- If WhatsApp asks for a passkey while linking, open `http://127.0.0.1:3180` (user `admin`, password `WAHA_API_KEY`). On a rented server WAHA has no port; [deploy.md](deploy.md#every-day) says how to open it.

### Link a number and switch on

1. As admin open **WhatsApp**, **Nomor** and press **Sambungkan nomor**. On the phone: WhatsApp, Linked devices, Link a device, scan the code.
2. Fill in phone numbers on the penerobos, KI, Wakil KI and admin accounts.
3. Press **Nyalakan notifikasi** under **WhatsApp**, **Notifikasi**. It says first how many people will get messages. Then send a test message to yourself.

While notifications are off, messages are only logged, the test message too. Nothing logged before the switch goes out later.

### Choose which messages go out

Under **WhatsApp**, **Notifikasi** every message has a switch, on until admin turns it off (`/admin/whatsapp/notifications`).

- The list is `SWITCHES` in `src/lib/whatsapp/switches.ts`, one for each kind and receiver. They are ordinary settings, `notice_<name>`, so a new one needs no migration. Put it in `STEPS` of the page too, and who gets it in `RECEIVERS`, which the page counts people by.
- A message that is off is still written down, as `logged` with the reason `muted`, and never goes out later. The switch is read when a message is queued and again when it is sent.
- **Nyalakan notifikasi** (`whatsappSending`) wins over all of them, password codes included. Those codes and the notice that follows have no switch of their own.
- **Buka lagi** (admin) and **Kembalikan** (KI) have a switch for that one time. Turned off, the message is written down as `not_wanted`. Where nobody would get it anyway, the page says why instead.
- When the KI approves, every admin account in use with a number is asked to look at the report. The approval is final all the same. This message has no PDF.

### Language

Every message is in the language its receiver chose with the flag button (`users.language`), and the bot answers in the language of whoever asks, in a group too. Nobody chose, or the number is unknown: Indonesian. The text is made when a message is queued, so a later choice counts from the next message on. A password code keeps the language it was queued in. The report and its PDF are always in Indonesian.

### Who gets the KI's messages

The KI. A Wakil KI gets a message, and may decide, only once a penerobos has passed the report to him (`decidesNow` in `src/lib/permissions.ts`), and reminders then go to him. The KI can still decide too. Whoever decides first settles it, and what still waits for the other is dropped before it goes out. Accounts of a desa get no messages about reports, whatever their role.

### Report PDFs

- When a report is approved, that kelompok's penerobos and KI get the PDF, and so does the Wakil KI who had the report. When admin opens a report again and the KI approves it once more, they get the new one, which says it replaces the earlier one.
- Anyone who may open an approved report, or the desa report, can press **Kirim ke WhatsApp saya**, for one month or for several. It goes to the number on their own account. There is no field for another number.
- The reminder three days before the deadline also goes to the KI, marked as a copy.
- Only approved reports are sent. Right before sending, the app checks again that the report is still approved and that this person may still open it.
- The message text has no figures, the PDF does. Whoever receives it can forward it.
- Making a PDF takes a few seconds and some memory, the same as **Unduh PDF**.

Sending files needs no paid WAHA. Since version 2026.6.1 everything from WAHA Plus is in the free version ([WAHA Plus](https://waha.devlike.pro/docs/how-to/waha-plus/)), and `sendFile` works with the GOWS engine ([list of features](https://waha.devlike.pro/docs/how-to/send-messages/#features)). We use 2026.11.1. CI checks both with the real container.

### The bot

Answers questions in WhatsApp about who has sent a report, how far one is, and sends approved PDFs. It never answers what is in a report. All its switches are off at first and stand under **WhatsApp**, **Bot**: the bot, private messages, and each group. The steps for admin are in the Indonesian part.

**Key.** It needs a key from the [Anthropic console](https://platform.claude.com/settings/keys). **Set a spending limit on it first**, in the console under the workspace the key belongs to. The app's own limits keep the cost low, but only that one holds if the key ever leaks. On a rented server, without the key ending up in the shell's history:

```bash
ssh deploy@<ip> laporan env-set   # type ANTHROPIC_API_KEY=... , Enter, then Ctrl+D
ssh deploy@<ip> laporan restart   # applies it
```

On your own computer put `ANTHROPIC_API_KEY` in `.env`. Without it the bot answers every question with an apology, and everything else works.

**What the AI does.** It only turns a message into one of five requests, with a kelompok and months (`src/lib/bot/understand.ts`). It gets the message, the date and the names of the kelompok this person may ask about, and never anything from a report. What it says is checked against those same values. The app then decides who may have what (`src/lib/permissions.ts`), and answers with fixed texts (`src/lib/bot/texts.ts`). So a message that tricks the AI gets the sender nothing they could not ask for plainly. `scripts/bot-questions.ts` tries it with questions as people write them.

**What changes in WAHA.** Turning the bot on gives the session a webhook and lets groups in, and WAHA connects again for that; the number stays linked. WAHA then keeps no messages, and with `WHATSAPP_DOWNLOAD_MEDIA=false` fetches no photos or videos. Turning it off puts the old settings back.

Nobody has tried that change with a linked number yet. So turn the bot on for the first time at a moment when the phone with the number is at hand and the number can be linked again: open **WhatsApp**, **Nomor** afterwards, and scan the code if it is no longer connected.

- **Incoming messages** arrive at `/api/whatsapp/incoming`, signed with a key made from `WAHA_API_KEY`. Caddy answers 404 there, so only WAHA reaches it. After changing `WAHA_API_KEY`, turn the bot off and on once.
- **Who is asking** is the account with that number. Without one, blocked, or with two accounts that have different rights, the answer is one polite no, at most twice a day.
- **Limits** are in `src/lib/bot/log.ts`: 15 an hour and 40 a day for one person, 100 and 300 for all accounts together, 8 PDFs an hour for one person. Numbers without an account count apart: 20 answers a day for all of them.
- **Without the AI:** plain thanks and confirmations get no answer, and a bare greeting gets the examples (`src/lib/bot/smalltalk.ts`).
- **What is kept:** the table `bot_questions` has who asked, the kind of request and how it ended, for 90 days. Never the text, a number or a group: a sender is a hash with a key made from `WAHA_API_KEY`.
- **When the AI fails** there is one apology in ten minutes, and nothing is tried again. The reason is in `laporan logs app`, on lines that start with `Bot:`.

### Forgotten passwords

**Lupa kata sandi?** on the login page sends a six-digit code to the number on the account. With the right code the person chooses a new password and is signed in; every other session of that account ends, and a message tells the owner. The rules are in `src/lib/auth/reset.ts`.

- **Code:** random, valid for 10 minutes from asking, works once, five wrong tries, only in the browser that asked. A newer code cancels it. The database holds its scrypt hash. It is made at the moment of sending, so the message in the queue and in admin's log has dots in its place, and errors from WAHA about it are not printed.
- **Same answer for everyone:** the page answers before the app looks up whose login it is. An account that does not exist, has no number, is blocked or is an admin looks the same up to the last wrong try.
- **Limits:**

  | For | At most | On screen |
  | --- | --- | --- |
  | What was typed | 1 a minute, 3 an hour, 6 a day | Countdown |
  | One internet address | 10 an hour, 30 a day | Refusal |
  | One WhatsApp number, over all its accounts | 3 codes an hour, 6 a day | Nothing, because it would tell that the account exists |
  | The whole app | 20 codes an hour, 60 a day | Nothing. A line in the app's log |

- **No code for:** accounts without a number, blocked or deregistered ones, and admin. Whoever holds an admin's phone would otherwise hold the whole app.
- **Sending:** at once, also at night and during the system lock, before other messages. A code that cannot leave while it is valid is dropped.

### When it disconnects

- **Nomor terputus** or **Nomor belum tersambung:** press the button and scan again.
- **Server WhatsApp tidak menjawab:** check `docker compose --profile whatsapp logs waha`, or `laporan logs waha` on a rented server.
- Messages wait up to a day and are then marked **Gagal**. **Kirim lagi** sends one again.
- **PDF-nya tidak bisa dibuat** means the PDF failed three times. The reason is in the app's log.
- **Tidak pasti** means there was no clear answer, so the message may have arrived. The app never repeats these by itself. Look on the phone before sending again.

## For developers

`pnpm dev:local` always uses a fake WAHA (`scripts/fake-waha.ts`), so nothing can reach a real number. `GET /fake` on its address shows what would have been sent, `GET /fake/file/1` opens the file of the first message, and `POST /fake {"status":"WORKING"}` pretends a number was linked. `POST /fake/ask {"from": "61491570156", "text": "..."}` writes to the bot, with `"group"` and `"tag": true` for a group, and a simple stand-in (`scripts/fake-ai.ts`) takes the place of the AI. `src/lib/whatsapp/types.ts` is the interface another provider would implement.

How a PDF is made without a login: `printPageFor` in `src/lib/pdf.ts` opens the report's own page in our Chromium, on 127.0.0.1, with a pass for that one page and that one receiver (`src/lib/auth/print-pass.ts`). The pass is random, lives in the memory of the process for as long as the PDF is made (two minutes at most), and is not a login: only pages with `requireViewer({ printable: true })` accept it, and no action does. The page then applies the receiver's own rights. The bytes go to WAHA inside the request, so there is no address to fetch them from and no copy on disk. `src/lib/whatsapp/attachment.ts` decides whether a PDF may go out, before and after it is made.

`scripts/check-wa-pdf.sh` runs all of this in the production image with a fake WAHA.
