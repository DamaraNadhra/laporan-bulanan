import type { IconName } from "@/components/ui/icons";
import { both, type Text } from "@/lib/language";
import { canManageAccounts, canViewDesa, decides, type Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";

export interface SearchPage {
  href: string;
  icon: IconName;
  name: Text;
  /** What can be found or done there, in words people may search for. Shown when it was one of these that was found. */
  also?: Text;
}

/** What the addresses of someone's own pages need. */
export interface PagePlaces {
  /** The slug of their own kelompok, for a kelompok account. */
  kelompok?: string;
  /** The desa they may open, for desa and admin. */
  desas: { slug: string; name: string }[];
  /** The month the desa pages open on. */
  month: string | null;
}

/**
 * The pages someone can go to: those of their menu, and the few that stand one step deeper. The page itself still asks who is there.
 * tests/search.test.ts fails when the menu has a page that is not here.
 */
export function searchPages(viewer: Viewer, places: PagePlaces): SearchPage[] {
  const several = both("Laporan beberapa bulan", "Report over several months");
  const ranges = both("kuartal, semester, tahun, periode, grafik", "quarter, half-year, year, period, graphs");
  const pages: SearchPage[] = [];

  if (places.kelompok !== undefined) {
    pages.push(
      decides(viewer)
        ? { href: routes.home, icon: "stamp", name: both("Periksa laporan", "Check reports"), also: both("beranda, setujui, tanda tangan", "home, approve, sign") }
        : { href: routes.home, icon: "clipboard-list", name: both("Laporan bulan ini", "This month’s report"), also: both("beranda, isi laporan", "home, fill in the report") },
      { href: routes.periods(places.kelompok), icon: "chart-column", name: several, also: ranges },
    );
  }

  const { admin } = routes;
  if (canManageAccounts(viewer)) {
    pages.push(
      { href: routes.home, icon: "house", name: both("Beranda", "Home") },
      { href: admin.accounts, icon: "users-round", name: both("Akun", "Accounts"), also: both("orang, pengguna, nomor HP", "people, users, phone numbers") },
      { href: admin.kelompok, icon: "map-pin", name: both("Desa dan kelompok", "Desa and kelompok"), also: both("zona waktu", "time zone") },
      { href: admin.months, icon: "calendar-clock", name: both("Bulan", "Months"), also: both("batas kirim, tenggat, tutup bulan, bulan pertama", "deadline, close a month, first month") },
    );
  }

  if (canViewDesa(viewer)) {
    for (const { slug, name } of places.desas) {
      const one = places.desas.length === 1;
      const desa = one ? undefined : slug;
      const of = (text: Text) => (one ? text : both(`${text.id} ${name}`, `${text.en}, ${name}`));
      const board = viewer.level === "desa" ? routes.home : places.month && routes.desaStatus(places.month, desa);
      if (board) pages.push({ href: board, icon: "chart-column", name: of(both("Papan desa", "Desa board")), also: both("beranda", "home") });
      if (places.month) pages.push({ href: routes.desaReport(places.month, desa), icon: "file-text", name: of(both("Laporan desa", "Desa report")) });
      pages.push({ href: routes.desaPeriods(desa), icon: "calendar-clock", name: of(several), also: ranges });
    }
  }

  pages.push({ href: routes.notulen, icon: "file-text", name: both("Notulen", "Notulen"), also: both("musyawarah, pleno", "minutes, plenary") });

  if (canManageAccounts(viewer)) {
    pages.push(
      { href: admin.faq, icon: "circle-question", name: both("Atur tanya jawab (FAQ)", "Edit questions (FAQ)") },
      { href: admin.whatsapp, icon: "send", name: both("WhatsApp", "WhatsApp"), also: both("nomor, notifikasi, bot", "number, notifications, bot") },
      { href: admin.whatsappNumber, icon: "link", name: both("Nomor WhatsApp", "WhatsApp number"), also: both("nomor pengirim, sambungkan, kode QR", "sending number, connect, QR code") },
      { href: admin.notices, icon: "send", name: both("Notifikasi", "Notifications"), also: both("pesan WhatsApp, pengingat", "WhatsApp messages, reminders") },
      { href: admin.bot, icon: "message-square-text", name: both("Bot WhatsApp", "WhatsApp bot"), also: both("grup, pesan pribadi, menjawab pertanyaan", "groups, private messages, answers questions") },
      { href: admin.testMessage, icon: "circle-check", name: both("Pesan uji", "Test message"), also: both("coba kirim WhatsApp", "try sending by WhatsApp") },
      { href: admin.messageLog, icon: "list-checks", name: both("Catatan pesan", "Message log"), also: both("pesan terkirim, gagal, kirim lagi", "sent and failed messages, send again") },
      { href: admin.photos, icon: "image", name: both("Foto", "Photos"), also: both("gambar, foto ditahan, foto ditolak", "pictures, held photos, refused photos") },
      { href: admin.history, icon: "history", name: both("Riwayat", "History"), also: both("siapa melakukan apa", "who did what") },
      { href: admin.settings, icon: "settings", name: both("Pengaturan", "Settings"), also: both("kunci sistem, kata sandi awal", "system lock, first password") },
    );
  }

  pages.push(
    { href: routes.faq, icon: "circle-question", name: both("Tanya jawab (FAQ)", "Questions (FAQ)"), also: both("bantuan, cara pakai", "help, how to use the app") },
    { href: routes.password, icon: "key", name: both("Ganti kata sandi", "Change password"), also: both("akun saya", "my account") },
  );
  return pages;
}
