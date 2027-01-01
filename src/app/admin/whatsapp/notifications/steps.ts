import type { IconName } from "@/components/ui/icons";
import type { Audience } from "@/lib/data/notices";
import { both, type Text } from "@/lib/language";
import type { SwitchName } from "@/lib/whatsapp/switches";

export interface Line {
  name: SwitchName;
  label: Text;
  /** Null for whoever asked for it. */
  to: Audience | null;
  /** In the list, in a few words. */
  when: Text;
  /** Beside the message, in a sentence. */
  sent: Text;
}

export const AUDIENCE: Record<Audience, Text> = {
  penerobos: both("Penerobos", "Penerobos"),
  ki: both("KI", "KI"),
  wakil_ki: both("Wakil KI", "Wakil KI"),
  admin: both("Admin", "Admin"),
};

const AT_ONCE = both("Langsung", "Straight away");

/** Every message with a switch, in the order a report goes through. */
export const STEPS: { title: Text; icon: IconName; lines: Line[] }[] = [
  {
    title: both("Laporan dikirim ke KI", "Report sent to the KI"),
    icon: "send",
    lines: [
      {
        name: "submitted",
        label: both("Laporan menunggu disetujui", "Report waiting for approval"),
        to: "ki",
        when: AT_ONCE,
        sent: both("Dikirim langsung setelah penerobos mengirim laporan.", "Goes out as soon as the penerobos sends the report."),
      },
      {
        name: "passed_on",
        label: both("Laporan diteruskan ke Wakil KI", "Report passed to a Wakil KI"),
        to: "wakil_ki",
        when: AT_ONCE,
        sent: both("Dikirim langsung setelah penerobos meneruskan laporan, hanya ke Wakil KI yang dituju.", "Goes out as soon as the penerobos passes the report on, only to that Wakil KI."),
      },
      {
        name: "remind_ki_waiting",
        label: both("Belum diperiksa sehari", "Not checked for a day"),
        to: "ki",
        when: both("Setelah 24 jam", "After 24 hours"),
        sent: both("Dikirim sekali, setelah laporan menunggu 24 jam. Kalau sudah diteruskan, dikirim ke Wakil KI yang memegangnya.", "Goes out once, when the report has waited 24 hours. If it was passed on, it goes to the Wakil KI who has it."),
      },
      {
        name: "remind_ki_deadline",
        label: both("Belum diperiksa, hari terakhir", "Not checked, last day"),
        to: "ki",
        when: both("Pukul 09.00 hari itu", "At 09:00 that day"),
        sent: both("Dikirim pukul 09.00 di hari batas kirim. Kalau sudah diteruskan, dikirim ke Wakil KI yang memegangnya.", "Goes out at 09:00 on the day of the deadline. If it was passed on, it goes to the Wakil KI who has it."),
      },
    ],
  },
  {
    title: both("Laporan dikembalikan", "The report is sent back"),
    icon: "undo-2",
    lines: [
      {
        name: "returned",
        label: both("Laporan dikembalikan", "Report sent back"),
        to: "penerobos",
        when: AT_ONCE,
        sent: both("Dikirim langsung, dengan catatan KI. KI bisa memilih untuk tidak memberi tahu.", "Goes out straight away, with the KI’s note. The KI can choose not to tell them."),
      },
      {
        name: "returned_ki",
        label: both("Dikembalikan oleh Wakil KI", "Sent back by a Wakil KI"),
        to: "ki",
        when: AT_ONCE,
        sent: both("Dikirim langsung kalau Wakil KI yang mengembalikan, dengan catatannya.", "Goes out straight away when a Wakil KI sends it back, with his note."),
      },
    ],
  },
  {
    title: both("Laporan disetujui", "The report is approved"),
    icon: "circle-check",
    lines: [
      {
        name: "approved_penerobos",
        label: both("Laporan disetujui, dengan PDF", "Report approved, with PDF"),
        to: "penerobos",
        when: AT_ONCE,
        sent: both("Dikirim langsung setelah laporan disetujui, dengan PDF.", "Goes out as soon as the report is approved, with the PDF."),
      },
      {
        name: "approved_ki",
        label: both("Laporan disetujui, dengan PDF", "Report approved, with PDF"),
        to: "ki",
        when: AT_ONCE,
        sent: both("Dikirim langsung setelah laporan disetujui, dengan PDF. Wakil KI yang memegang laporan juga dapat.", "Goes out as soon as the report is approved, with the PDF. The Wakil KI who had the report gets it too."),
      },
      {
        name: "approved_admin",
        label: both("Laporan untuk diperiksa admin", "Report for admin to check"),
        to: "admin",
        when: AT_ONCE,
        sent: both("Dikirim langsung setelah laporan disetujui.", "Goes out as soon as the report is approved."),
      },
    ],
  },
  {
    title: both("Admin membuka lagi", "Admin opens it again"),
    icon: "lock-open",
    lines: [
      {
        name: "reopened",
        label: both("Laporan dibuka lagi", "Report reopened"),
        to: "penerobos",
        when: AT_ONCE,
        sent: both("Dikirim langsung, dengan alasan admin. Admin bisa memilih untuk tidak memberi tahu.", "Goes out straight away, with admin’s reason. Admin can choose not to tell them."),
      },
    ],
  },
  {
    title: both("Batas kirim mendekat", "The deadline comes near"),
    icon: "calendar-clock",
    lines: [
      {
        name: "remind_penerobos",
        label: both("Pengingat kirim laporan", "Reminder to send the report"),
        to: "penerobos",
        when: both("3 hari, 1 hari, hari itu", "3 days, 1 day, that day"),
        sent: both("Dikirim pukul 09.00: 3 hari dan 1 hari sebelum batas kirim, lalu hari itu.", "Goes out at 09:00: 3 days and 1 day before the deadline, then on the day."),
      },
      {
        name: "remind_ki_copy",
        label: both("Tembusan pengingat", "Copy of the reminder"),
        to: "ki",
        when: both("3 hari sebelumnya", "3 days before"),
        sent: both("Dikirim pukul 09.00, 3 hari sebelum batas kirim.", "Goes out at 09:00, 3 days before the deadline."),
      },
    ],
  },
  {
    title: both("Diminta sendiri", "Asked for"),
    icon: "download",
    lines: [
      {
        name: "own_pdf",
        label: both("PDF ke WhatsApp sendiri", "PDF to one’s own WhatsApp"),
        to: null,
        when: AT_ONCE,
        sent: both("Dikirim langsung ke nomor orang yang memintanya.", "Goes straight to the number of whoever asks for it."),
      },
    ],
  },
];
