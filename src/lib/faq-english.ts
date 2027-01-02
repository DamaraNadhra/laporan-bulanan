import { createHash } from "node:crypto";

/**
 * The questions and answers that come with the app, in English. Each belongs to one Indonesian text, named by its `faqKey`.
 * As soon as admin or a migration changes that text, its translation no longer fits and is not used.
 */
const STARTING: Record<string, { question: string; answer: string }> = {
  // Bagaimana cara mengisi laporan?
  "a8fb1936e92fc4da": {
    question: "How do I fill in the report?",
    answer: "On Home, press the green button at the bottom, such as “Start with attendance”. Every part has its own page: attendance, infaq, census, building update, problems, and suggestions / questions.\n\nWhat you type is saved by itself. You can stop at any time and go on later.",
  },
  // Siapa saja yang bisa mengisi laporan?
  "845b11f3051c8055": {
    question: "Who can fill in the report?",
    answer: "The penerobos, the KU and the pengurus of a kelompok can fill in the report of their own kelompok, also in turns from their own phones.\n\nOnly the penerobos can send the report to the KI. The KI does not fill it in, but checks and approves it.",
  },
  // Bagaimana kalau bulan ini tidak ada pembangunan, kendala, atau usulan?
  "d39abfb54876e5fb": {
    question: "What if there is no building update, problem or suggestion this month?",
    answer: "Open that part, then tick “None yet” below the field. The part then counts as done.\n\nIf you leave it empty without a tick, it still counts as not filled in.",
  },
  // Untuk apa bagian “Laporan lainnya”?
  "0bc7e0ae9cc1246e": {
    question: "What is “Other matters” for?",
    answer: "For answering special questions from the daerah or the central office, when there are any that month.\n\nYou may leave this part empty. The report is still complete and can be sent, and this part is not printed.",
  },
  // Apa arti “Coba cek lagi”?
  "7555b7e71c181d6e": {
    question: "What does “Please check again” mean?",
    answer: "A number changed a lot since last month, or the attendance percentages add up to something far from 100%.\n\nIt is only a reminder. If the number is right, explain it in the note. You can still send the report.",
  },
  // Bagaimana kalau internet terputus waktu mengisi?
  "64dabd5b17012b73": {
    question: "What if the internet drops while I am filling in?",
    answer: "Just go on in the page that is already open. What you type is kept on your device first and is sent by itself once you are connected again.\n\nBefore you send the report to the KI, wait until it says “Saved automatically”.",
  },
  // Bagaimana cara mengirim laporan?
  "cb21b2918c315f02": {
    question: "How do I send the report?",
    answer: "Once six parts are filled in, the penerobos sees the button “Send to the KI” on the report page.\n\nThe deadline is at the top of that page. After the deadline the report is marked late, but it can still be sent until the month is closed.",
  },
  // Apa yang dilakukan KI?
  "6fd37c04633de01b": {
    question: "What does the KI do?",
    answer: "The KI checks the report that was sent, then presses “Approve” or “Send back”. A report that is sent back comes with a note about what needs fixing.\n\nTo approve, the KI signs on the screen with a finger or a mouse. A simple line is enough. On a keyboard, the arrow keys draw a line. The signature is shown on the report sheet of that month and in its PDF.\n\nThe desa only sees what is in the report after the KI has approved it.",
  },
  // Ada yang salah setelah laporan dikirim. Bagaimana memperbaikinya?
  "d5a802d630ea5698": {
    question: "Something is wrong after the report was sent. How do I fix it?",
    answer: "As long as the KI has not approved it, the penerobos opens the report and presses “Fix”. Once it is right, send it to the KI again.\n\nWhen the KI approves, the report is locked at once and only admin can open it again. A report that is opened again is sent to the KI once more.",
  },
  // Apa artinya kalau laporan terkunci?
  "46e64c0f5123cd69": {
    question: "What does it mean when a report is locked?",
    answer: "The KI has approved this report. You can still see and download it, but not change it.\n\nIf something is wrong, ask admin to open it again. After fixing, the report is sent to the KI and approved once more.\n\nIt is different when you see “Admin has locked the system”. That is for everyone and only for a while: reports and PDFs can still be seen, but nobody can fill in, send or approve yet.",
  },
  // Bagaimana mengunduh laporan sebagai PDF?
  "a65f16509a566664": {
    question: "How do I download the report as a PDF?",
    answer: "Open the report, choose “See the report sheet”, then press “Download PDF”. Until the KI approves, the PDF is marked DRAF, which means draft. The report itself is always in Indonesian.\n\nAfter the KI has approved, there is also a button “Send to my WhatsApp”. The PDF goes to the number in your account. If the number is missing or wrong, ask admin to correct it.\n\nOnce admin has turned on sending by WhatsApp, the penerobos and the KI also get the PDF as soon as the report is approved.",
  },
  // Bagaimana melihat laporan beberapa bulan sekaligus?
  "c853529c6efca7de": {
    question: "How do I see the report of several months together?",
    answer: "On Home, choose “Report over several months”. You can choose a quarter, a half-year, since January, or the months yourself.\n\nOnly months the KI has approved are counted. Attendance and infaq are added up. The census uses the last month, because the same people are counted again every month.",
  },
  // Bagaimana menambahkan foto?
  "1cca66c186666ae0": {
    question: "How do I add photos?",
    answer: "On the page of a report that can still be filled in, find Photos, then press “Add a photo”. At most 10 photos, each up to 10 MB. Press a photo to write a caption.\n\nEvery photo is checked automatically. A photo that is refused is not kept. A doubtful photo waits for admin to decide.",
  },
  // Di mana saya bisa membaca notulen?
  "b75d189101bfe4b5": {
    question: "Where can I read the notulen?",
    answer: "On Home, choose “Notulen”. A kelompok can read the notulen of the desa-kelompok plenary. The notulen of other musyawarah can only be seen by the desa and admin.\n\nThe desa or admin uploads the notulen.",
  },
  // Bagaimana mengganti kata sandi?
  "68702843a9603835": {
    question: "How do I change my password?",
    answer: "Press the picture of a person at the top right, then choose “Change password”.",
  },
  // Bagaimana kalau saya lupa kata sandi?
  "310bf9a24cd7f0a1": {
    question: "What if I forgot my password?",
    answer: "On the login page, press “Forgot your password?”, then type your user ID or phone number. A 6-digit code is sent by WhatsApp to the number in your account. Type the code, then make a new password. Do not give the code to anyone.\n\nIf the code does not arrive or your phone number is not registered yet, ask admin to make a new password for you. Admin accounts cannot use a WhatsApp code.\n\nAfter 5 wrong passwords, you have to wait 15 minutes before you can try again, or make a new password with a code.\n\nIf it says that your account is blocked, the password does not need changing. Ask admin to unblock it.",
  },
  // Bagaimana mengganti bahasa aplikasi?
  "5bc555601740d44e": {
    question: "How do I change the language of the app?",
    answer: "Press the flag button at the top right. It shows the language you are using now: ID for Indonesian, EN for English. What you are typing is not lost.\n\nYour choice is remembered with your account, also on other devices. WhatsApp messages to you use this language too, from the next message on. The report and its PDF stay in Indonesian.",
  },
  // Apa tugas penerobos, KI, Wakil KI, KU, dan PKU?
  "69c0fe44f53e1791": {
    question: "What do the penerobos, KI, Wakil KI, KU and PKU do?",
    answer: "In a kelompok:\nThe penerobos fills in the report and sends it to the KI.\nThe KU, the PKU and the pengurus help to fill it in, but do not send it.\nThe KI checks the report, then approves it with a signature or sends it back.\nThe Wakil KI does this when the KI is not available, once a penerobos has passed that report to him. The KI can still decide. Whoever decides first settles it, and that name stands under the signature.\n\nIn a desa, every account sees the same: the desa board, the approved reports and the notulen.",
  },
};

export const faqKey = (question: string, answer: string) => createHash("sha256").update(`${question}\n${answer}`).digest("hex").slice(0, 16);

/** Null when the Indonesian text is not, or no longer, one that came with the app. */
export const startingEnglish = (question: string, answer: string) => STARTING[faqKey(question, answer)] ?? null;
