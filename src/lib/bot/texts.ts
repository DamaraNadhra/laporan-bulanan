import type { ReportProgress } from "@/lib/data/statuses";
import type { SeenPeriod } from "@/lib/data/periods";
import { ROLE_LABEL } from "@/lib/labels";
import { both, onlyIndonesian, type Text, type Translate } from "@/lib/language";
import type { ReportState } from "@/lib/report/state";
import { monthCount, monthList, rangeLabel, type MonthRange } from "@/lib/report/range";
import { formatDateTime, formatMoment, monthLabel, SYDNEY, type Month } from "@/lib/time";

const paragraphs = (...parts: (string | false | null)[]) => parts.filter(Boolean).join("\n\n");
const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/** The same for no account, a blocked one, and a number on accounts with different rights. Whose language would it be? So always Indonesian. */
export const STRANGER = onlyIndonesian("Maaf, nomor ini tidak terdaftar untuk bertanya di sini. Kalau seharusnya bisa, hubungi admin.");

const EXAMPLES = [
  both("Siapa yang sudah kirim laporan bulan ini?", "Who has sent the report this month?"),
  both("Laporan kami sudah disetujui?", "Has our report been approved?"),
  both("Minta PDF laporan 3 bulan terakhir", "Send me the report PDF for the last 3 months"),
];

/** To the person asking about a kelompok they may not open: the state and nothing else. */
const SHORT: Record<ReportState, Text> = {
  upcoming: both("bulannya belum mulai", "the month has not begun yet"),
  draft: both("belum dikirim", "not sent yet"),
  returned: both("dikembalikan untuk diperbaiki", "sent back to be fixed"),
  reopened: both("dibuka lagi oleh admin, belum dikirim lagi", "reopened by admin, not sent again yet"),
  submitted: both("menunggu persetujuan", "waiting for approval"),
  approved: both("sudah disetujui", "approved"),
  closed: both("tidak dikirim sampai bulannya ditutup", "never sent before the month was closed"),
};
const BEFORE_THE_APP = both("sebelum aplikasi ini dipakai", "before this app was used");

const isIn = (r: ReportProgress) => r.state === "submitted" || r.state === "approved";

function stateOf(r: ReportProgress, now: Date, t: Translate) {
  const when = (at: Date) => formatMoment(at, r.kelompok.timezone, now, t);
  const by = (d: { role: string | null; name: string }) => `${t(ROLE_LABEL[d.role === "wakil_ki" ? "wakil_ki" : "ki"])} (${d.name})`;
  if (r.state === "approved" && r.approved) return t(`sudah disetujui ${by(r.approved)}, ${when(r.approved.at)}`, `approved by the ${by(r.approved)}, ${when(r.approved.at)}`);
  if (r.state === "returned" && r.returned) return t(`dikembalikan ${by(r.returned)} untuk diperbaiki, ${when(r.returned.at)}`, `sent back by the ${by(r.returned)} to be fixed, ${when(r.returned.at)}`);
  if (r.state === "submitted" && r.submittedAt) {
    const at = when(r.submittedAt);
    return r.passedTo
      ? t(`dikirim ${at}, diteruskan ke Wakil KI (${r.passedTo}), menunggu persetujuannya`, `sent ${at}, passed to the Wakil KI (${r.passedTo}), waiting for his approval`)
      : t(`dikirim ${at}, menunggu persetujuan KI`, `sent ${at}, waiting for the KI's approval`);
  }
  return t(SHORT[r.state]) + (r.late && r.state === "draft" ? t(", sudah lewat batas kirim", ", past the deadline") : "");
}

/**
 * Everything the bot can say, in the language of whoever asks: `texts(translate(viewer.language))`. The AI writes none of it,
 * and none of it holds a figure or a point from a report.
 */
export function texts(t: Translate) {
  const deadline = (p: SeenPeriod, now: Date) => {
    const at = formatDateTime(p.deadlineAt, SYDNEY, t);
    return now >= p.deadlineAt ? t(`Batas kirim sudah lewat: ${at} waktu Sydney.`, `The deadline has passed: ${at} Sydney time.`) : t(`Batas kirim: ${at} waktu Sydney.`, `Deadline: ${at} Sydney time.`);
  };
  const heading = (p: SeenPeriod) => t(`*Laporan ${monthLabel(p, t)}*`, `*${monthLabel(p, t)} report*`);

  return {
    locked: () => t("Sistem sedang dikunci admin, jadi saya belum bisa menjawab. Coba lagi nanti.", "Admin has locked the system, so I cannot answer yet. Try again later."),
    tooMany: () => t("Pertanyaannya sudah banyak. Saya istirahat dulu, coba lagi nanti.", "That was a lot of questions. I am taking a break, try again later."),
    failed: (link: string) => t(`Maaf, saya sedang tidak bisa menjawab. Coba lagi nanti, atau buka aplikasi:\n${link}`, `Sorry, I cannot answer right now. Try again later, or open the app:\n${link}`),
    help: () =>
      paragraphs(
        t(
          "Saya bisa menjawab siapa yang sudah kirim laporan, status laporan, dan mengirim PDF laporan. Saya hanya membaca tulisan, dan tiap pertanyaan perlu lengkap.",
          "I can tell you who has sent their report and where a report stands, and send you the PDF of a report. I only read written messages, and every question has to be complete.",
        ),
        t(`Contoh:\n${list(EXAMPLES.map(t))}`, `Examples:\n${list(EXAMPLES.map(t))}`),
      ),
    content: (link: string) =>
      paragraphs(
        t("Maaf, saya hanya menjawab soal administrasi laporan, bukan isinya.", "Sorry, I only answer questions about the administration of reports, not about what is in them."),
        t(`Isi laporan ada di aplikasi:\n${link}`, `You can read the reports in the app:\n${link}`),
      ),
    unlisted: (names: string[]) => paragraphs(t("Kelompok itu tidak saya temukan. Yang bisa ditanyakan:", "I cannot find that kelompok. You can ask about:"), list(names)),
    noMonth: (first: Month) => t(`Belum ada laporan untuk bulan itu. Laporan di aplikasi dimulai dari ${monthLabel(first, t)}.`, `There is no report for that month. Reports in the app start from ${monthLabel(first, t)}.`),
    notBegun: (range: MonthRange) =>
      t(
        `${rangeLabel(range, t)} belum mulai, jadi belum ada laporannya.`,
        monthCount(range) > 1 ? `${rangeLabel(range, t)} have not begun yet, so there are no reports for them.` : `${rangeLabel(range, t)} has not begun yet, so there is no report for it.`,
      ),

    submitted: (period: SeenPeriod, rows: ReportProgress[], now: Date) => {
      const places = [...new Set(rows.map((r) => r.desa))];
      const part = (some: ReportProgress[]) => {
        const sent = some.filter(isIn);
        const not = some.filter((r) => !isIn(r));
        const sentList = list(sent.map((r) => `${r.kelompok.name}: ${t(SHORT[r.state])}`));
        const notList = list(not.map((r) => (r.state === "draft" ? r.kelompok.name : `${r.kelompok.name}: ${t(SHORT[r.state])}`)));
        return paragraphs(
          sent.length > 0 && t(`Sudah kirim (${sent.length} dari ${some.length}):\n${sentList}`, `Sent (${sent.length} of ${some.length}):\n${sentList}`),
          sent.length === 0 ? t(`Belum ada yang kirim dari ${some.length} kelompok.`, `No kelompok has sent it yet (0 of ${some.length}).`) : not.length === 0 ? t("Semua sudah kirim.", "Everyone has sent it.") : null,
          sent.length > 0 && not.length > 0 && t(`Belum kirim:\n${notList}`, `Not sent yet:\n${notList}`),
        );
      };
      const body = places.length > 1 ? places.map((d) => paragraphs(`*${d}*`, part(rows.filter((r) => r.desa === d)))) : [part(rows)];
      return paragraphs(heading(period), ...body, deadline(period, now));
    },

    /** One or a few reports. Oldest month first. */
    status: (months: { period: SeenPeriod; rows: ReportProgress[] }[], now: Date) => {
      const lines = months.flatMap(({ period, rows }) => rows.map((r) => ({ r, period })));
      const [only] = lines;
      if (only && lines.length === 1) {
        const { r, period } = only;
        const waits = !isIn(r) && r.state !== "closed" && r.state !== "upcoming";
        const state = stateOf(r, now, t);
        return paragraphs(
          t(`Laporan ${monthLabel(period, t)} kelompok ${r.kelompok.name}: ${state}.`, `${monthLabel(period, t)} report of kelompok ${r.kelompok.name}: ${state}.`),
          waits && deadline(period, now),
        );
      }
      return months.map(({ period, rows }) => `${heading(period)}\n${list(rows.map((r) => `${r.kelompok.name}: ${stateOf(r, now, t)}`))}`).join("\n\n");
    },

    whichKelompok: (names: string[]) =>
      paragraphs(t("PDF laporan kelompok mana? Sebutkan satu kelompok dan bulannya. Pilihannya:", "Which kelompok's report PDF do you want? Name one kelompok and the month. You can choose from:"), list(names)),
    oneAtATime: () => t("Saya kirim PDF satu kelompok dulu. Sebutkan satu kelompok dan bulannya.", "I send the PDF of one kelompok at a time. Name one kelompok and the month."),
    notYours: (name: string) =>
      t(
        `Maaf, PDF laporan ${name} hanya untuk pengurus kelompok itu dan pengurus desa. Statusnya boleh ditanyakan.`,
        `Sorry, the report PDF of ${name} is only for those in charge of that kelompok and of the desa. You may ask where its report stands.`,
      ),
    tooManyPdfs: () => t("Saya sudah mengirim banyak PDF untuk Anda. Coba lagi sejam lagi, atau unduh di aplikasi.", "I have already sent you a lot of PDFs. Try again in an hour, or download it in the app."),
    pdf: (name: string, range: MonthRange, missing: string | null) =>
      paragraphs(t(`PDF laporan ${rangeLabel(range, t)} kelompok ${name}.`, `PDF of the ${rangeLabel(range, t)} report of kelompok ${name}.`), missing),
    noPdf: (name: string, asked: MonthRange, missing: string | null) =>
      paragraphs(
        t(
          `Belum ada PDF laporan ${rangeLabel(asked, t)} kelompok ${name}. PDF baru ada setelah laporannya disetujui.`,
          `There is no PDF yet of the ${rangeLabel(asked, t)} report of kelompok ${name}. The PDF is only there once the report has been approved.`,
        ),
        missing,
      ),
    pdfFailed: (link: string) => t(`Maaf, PDF-nya sedang tidak bisa dibuat. Coba lagi nanti, atau unduh di aplikasi:\n${link}`, `Sorry, the PDF cannot be made right now. Try again later, or download it in the app:\n${link}`),
    pdfChanged: () => t("Laporannya baru saja berubah, jadi PDF-nya tidak saya kirim. Cek dulu statusnya.", "The report has just changed, so I did not send the PDF. Check first where it stands."),

    /** `Yang tidak ada: November (menunggu persetujuan), Januari (belum dikirim).` Null when nothing is missing. */
    missing: (asked: MonthRange, months: { month: Month; why: ReportState | "unknown" }[]) => {
      if (!months.length) return null;
      const reasons = [...new Set(months.map((m) => m.why))];
      const each = reasons.map((w) => `${monthList(asked, months.filter((m) => m.why === w).map((m) => m.month), t)} (${t(w === "unknown" ? BEFORE_THE_APP : SHORT[w])})`).join("; ");
      return t(`Yang tidak ada: ${each}.`, `Missing: ${each}.`);
    },
  };
}
