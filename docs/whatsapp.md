# WhatsApp

[English below](#english)

## Panduan singkat

Aplikasi mengirim tautan dan pengingat dari satu nomor WhatsApp. Pakai nomor khusus, bukan nomor pribadi. Cara ini tidak resmi dari WhatsApp, jadi nomornya bisa diblokir. Risikonya lebih kecil kalau tiap penerobos dan KI menyimpan nomor itu dan menyapanya sekali.

### Menyambungkan nomor

1. Masuk sebagai admin, buka **/admin/whatsapp**, lalu tekan **Sambungkan nomor**.
2. Di HP dengan nomor khusus itu, buka WhatsApp, **Perangkat tertaut**, **Tautkan perangkat**.
3. Pindai kode di layar. Kodenya berganti sendiri. Kalau terlambat, tekan **Sambungkan lagi**.
4. HP itu harus tetap aktif. Buka WhatsApp di sana paling tidak dua minggu sekali.

### Menyalakan pengiriman

1. Isi nomor HP di akun penerobos dan KI. Yang belum punya nomor disebut di halaman WhatsApp.
2. Nyalakan **Pengiriman WhatsApp** di pengaturan admin.
3. Kirim **pesan uji** ke nomor Anda sendiri.

Selama pengiriman mati, pesan hanya dicatat. Pesan yang tercatat sebelum dinyalakan tidak dikirim belakangan.

### Yang dikirim

| Kapan | Kepada |
| --- | --- |
| Laporan dikirim ke KI | KI |
| Laporan dikembalikan, disetujui, atau dibuka lagi oleh admin | Penerobos |
| Laporan belum dikirim: 3 hari sebelum batas, 1 hari sebelum, dan hari terakhir | Penerobos |
| Laporan menunggu 24 jam, dan pada hari terakhir | KI |

Pengingat keluar pukul 09.00 waktu setempat. Tidak ada pesan antara pukul 20.00 dan 08.00. Isinya status dan tautan, tanpa angka laporan.

### Kalau sambungan terputus

1. Buka **/admin/whatsapp**. Kalau tertulis **Sambungan terputus** atau **WhatsApp belum tersambung**, tekan tombol sambungkan dan pindai kodenya lagi.
2. Kalau tertulis **Server WhatsApp tidak menjawab**, minta pengelola server memeriksa kontainer `waha`.
3. Pesan menunggu paling lama sehari, lalu ditandai **Gagal**. Buka pesannya dan tekan **Kirim lagi**.
4. **Tidak pasti** artinya WhatsApp tidak menjawab dan pesannya mungkin sudah sampai. Cek dulu di HP, baru kirim lagi kalau memang belum ada.

## English

The app sends links and reminders from one WhatsApp number. Use a separate number, not a personal one. This is not WhatsApp's official service, so the number can be banned. The risk is lower when each penerobos and KI saves the number and writes to it once.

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

1. As admin open **/admin/whatsapp** and press **Sambungkan nomor**. On the phone: WhatsApp, Linked devices, Link a device, scan the code.
2. Fill in phone numbers on the penerobos and KI accounts.
3. Turn on **Pengiriman WhatsApp** in admin's settings, then send a test message to yourself.

While sending is off, messages are only logged. Nothing logged before the switch goes out later.

### When it disconnects

- **Sambungan terputus** or **WhatsApp belum tersambung:** press the button and scan again.
- **Server WhatsApp tidak menjawab:** check `docker compose --profile whatsapp logs waha`, or `laporan logs waha` on a rented server.
- Messages wait up to a day and are then marked **Gagal**. **Kirim lagi** sends one again.
- **Tidak pasti** means there was no clear answer, so the message may have arrived. The app never repeats these by itself. Look on the phone before sending again.

## For developers

`pnpm dev:local` always uses a fake WAHA (`scripts/fake-waha.ts`), so nothing can reach a real number. `GET /fake` on its address shows what would have been sent, and `POST /fake {"status":"WORKING"}` pretends a number was linked. `src/lib/whatsapp/types.ts` is the interface another provider would implement.
