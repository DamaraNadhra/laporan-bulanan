import type { ReportProgress } from "@/lib/data/statuses";
import type { SeenPeriod } from "@/lib/data/periods";
import type { ReportState } from "@/lib/report/state";
import { monthList, rangeLabel, type MonthRange } from "@/lib/report/range";
import { formatDateTime, formatMoment, monthLabel, SYDNEY, type Month } from "@/lib/time";

/**
 * Everything the bot can say. Always Indonesian, like all WhatsApp messages. The AI writes none of it, and none of it holds a
 * figure or a point from a report.
 */
const paragraphs = (...parts: (string | false | null)[]) => parts.filter(Boolean).join("\n\n");
const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

const EXAMPLES = ["Siapa yang sudah kirim laporan bulan ini?", "Laporan kami sudah disetujui?", "Minta PDF laporan 3 bulan terakhir"];

/** To the person asking about a kelompok they may not open: the state and nothing else. */
const SHORT: Record<ReportState, string> = {
  upcoming: "bulannya belum mulai",
  draft: "belum dikirim",
  returned: "dikembalikan untuk diperbaiki",
  reopened: "dibuka lagi oleh admin, belum dikirim lagi",
  submitted: "menunggu persetujuan",
  approved: "sudah disetujui",
  closed: "tidak dikirim sampai bulannya ditutup",
};

const isIn = (r: ReportProgress) => r.state === "submitted" || r.state === "approved";

function stateOf(r: ReportProgress, now: Date) {
  const when = (at: Date) => formatMoment(at, r.kelompok.timezone, now);
  const by = (d: { role: string | null; name: string }) => `${d.role === "wakil_ki" ? "Wakil KI" : "KI"} (${d.name})`;
  if (r.state === "approved" && r.approved) return `sudah disetujui ${by(r.approved)}, ${when(r.approved.at)}`;
  if (r.state === "returned" && r.returned) return `dikembalikan ${by(r.returned)} untuk diperbaiki, ${when(r.returned.at)}`;
  if (r.state === "submitted" && r.submittedAt) {
    const sent = `dikirim ${when(r.submittedAt)}`;
    return r.passedTo ? `${sent}, diteruskan ke Wakil KI (${r.passedTo}), menunggu persetujuannya` : `${sent}, menunggu persetujuan KI`;
  }
  return SHORT[r.state] + (r.late && r.state === "draft" ? ", sudah lewat batas kirim" : "");
}

const deadline = (p: SeenPeriod, now: Date) => `Batas kirim${now >= p.deadlineAt ? " sudah lewat" : ""}: ${formatDateTime(p.deadlineAt, SYDNEY)} waktu Sydney.`;

export const texts = {
  /** The same for no account, a blocked one, and a number on accounts with different rights. */
  stranger: () => "Maaf, nomor ini tidak terdaftar untuk bertanya di sini. Kalau seharusnya bisa, hubungi admin.",
  locked: () => "Sistem sedang dikunci admin, jadi saya belum bisa menjawab. Coba lagi nanti.",
  tooMany: () => "Pertanyaannya sudah banyak. Saya istirahat dulu, coba lagi nanti.",
  failed: (link: string) => `Maaf, saya sedang tidak bisa menjawab. Coba lagi nanti, atau buka aplikasi:\n${link}`,
  help: () => paragraphs("Saya bisa menjawab siapa yang sudah kirim laporan, status laporan, dan mengirim PDF laporan. Saya hanya membaca tulisan, dan tiap pertanyaan perlu lengkap.", `Contoh:\n${list(EXAMPLES)}`),
  content: (link: string) => paragraphs("Maaf, saya hanya menjawab soal administrasi laporan, bukan isinya.", `Isi laporan ada di aplikasi:\n${link}`),
  unlisted: (names: string[]) => paragraphs("Kelompok itu tidak saya temukan. Yang bisa ditanyakan:", list(names)),
  noMonth: (first: string) => `Belum ada laporan untuk bulan itu. Laporan di aplikasi dimulai dari ${first}.`,
  notBegun: (range: MonthRange) => `${monthsAsked(range)} belum mulai, jadi belum ada laporannya.`,

  submitted: (period: SeenPeriod, rows: ReportProgress[], now: Date) => {
    const places = [...new Set(rows.map((r) => r.desa))];
    const part = (some: ReportProgress[]) => {
      const sent = some.filter(isIn);
      const not = some.filter((r) => !isIn(r));
      return paragraphs(
        sent.length > 0 && `Sudah kirim (${sent.length} dari ${some.length}):\n${list(sent.map((r) => `${r.kelompok.name}: ${SHORT[r.state]}`))}`,
        sent.length === 0 ? `Belum ada yang kirim dari ${some.length} kelompok.` : not.length === 0 ? "Semua sudah kirim." : null,
        sent.length > 0 && not.length > 0 && `Belum kirim:\n${list(not.map((r) => (r.state === "draft" ? r.kelompok.name : `${r.kelompok.name}: ${SHORT[r.state]}`)))}`,
      );
    };
    const body = places.length > 1 ? places.map((d) => paragraphs(`*${d}*`, part(rows.filter((r) => r.desa === d)))) : [part(rows)];
    return paragraphs(`*Laporan ${period.label}*`, ...body, deadline(period, now));
  },

  /** One or a few reports. Oldest month first. */
  status: (months: { period: SeenPeriod; rows: ReportProgress[] }[], now: Date) => {
    const lines = months.flatMap(({ period, rows }) => rows.map((r) => ({ r, period })));
    const [only] = lines;
    if (only && lines.length === 1) {
      const waits = !isIn(only.r) && only.r.state !== "closed" && only.r.state !== "upcoming";
      return paragraphs(`Laporan ${only.period.label} kelompok ${only.r.kelompok.name}: ${stateOf(only.r, now)}.`, waits && deadline(only.period, now));
    }
    return months.map(({ period, rows }) => `*Laporan ${period.label}*\n${list(rows.map((r) => `${r.kelompok.name}: ${stateOf(r, now)}`))}`).join("\n\n");
  },

  whichKelompok: (names: string[]) => paragraphs("PDF laporan kelompok mana? Sebutkan satu kelompok dan bulannya. Pilihannya:", list(names)),
  oneAtATime: () => "Saya kirim PDF satu kelompok dulu. Sebutkan satu kelompok dan bulannya.",
  notYours: (name: string) => `Maaf, PDF laporan ${name} hanya untuk pengurus kelompok itu dan pengurus desa. Statusnya boleh ditanyakan.`,
  tooManyPdfs: () => "Saya sudah mengirim banyak PDF untuk Anda. Coba lagi sejam lagi, atau unduh di aplikasi.",
  pdf: (name: string, range: MonthRange, missing: string | null) => paragraphs(`PDF laporan ${rangeLabel(range)} kelompok ${name}.`, missing),
  noPdf: (name: string, asked: string, missing: string | null) => paragraphs(`Belum ada PDF laporan ${asked} kelompok ${name}. PDF baru ada setelah laporannya disetujui.`, missing),
  pdfFailed: (link: string) => `Maaf, PDF-nya sedang tidak bisa dibuat. Coba lagi nanti, atau unduh di aplikasi:\n${link}`,
  pdfChanged: () => "Laporannya baru saja berubah, jadi PDF-nya tidak saya kirim. Cek dulu statusnya.",
};

/** `Yang tidak ada: November (menunggu persetujuan), Januari (belum dikirim).` Null when nothing is missing. */
export function missingMonths(asked: MonthRange, missing: { month: Month; why: ReportState | "unknown" }[]): string | null {
  if (!missing.length) return null;
  const why = (w: ReportState | "unknown") => (w === "unknown" ? "sebelum aplikasi ini dipakai" : SHORT[w]);
  const reasons = [...new Set(missing.map((m) => m.why))];
  return `Yang tidak ada: ${reasons.map((w) => `${monthList(asked, missing.filter((m) => m.why === w).map((m) => m.month))} (${why(w)})`).join("; ")}.`;
}

export const monthsAsked = (range: MonthRange) => (range.from.year === range.to.year && range.from.month === range.to.month ? monthLabel(range.to) : rangeLabel(range));
