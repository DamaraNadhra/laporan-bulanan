import { useT } from "#use-t";
import { TextArea, TextField } from "@/components/ui/field";
import { MAX_ANSWER, MAX_QUESTION } from "@/lib/faq";
import styles from "./faq.module.css";

export interface QuestionAndAnswer {
  question: string;
  answer: string;
}

/** `english` is what people who use the app in English read now, when that is not the Indonesian text. */
export function FaqFields({ text, english }: { text?: QuestionAndAnswer; english?: QuestionAndAnswer | null }) {
  const t = useT();
  return (
    <>
      <TextField label={t("Pertanyaan", "Question")} name="question" defaultValue={text?.question} maxLength={MAX_QUESTION} autoComplete="off" required />
      <TextArea label={t("Jawaban", "Answer")} name="answer" defaultValue={text?.answer} maxLength={MAX_ANSWER} rows={8} hint={t("Baris baru ikut tampil. Jangan menulis kata sandi di sini.", "New lines are kept. Do not write passwords here.")} required />
      <fieldset className={styles.english}>
        <legend>{t("Dalam bahasa Inggris, boleh dikosongkan", "In English, may be left empty")}</legend>
        <p>{t("Untuk yang memakai aplikasi dalam bahasa Inggris. Kalau kosong, mereka membaca yang bahasa Indonesia.", "For people who use the app in English. If this is empty, they read the Indonesian text.")}</p>
        <TextField label={t("Pertanyaan (bahasa Inggris)", "Question (English)")} name="questionEn" lang="en" defaultValue={english?.question} maxLength={MAX_QUESTION} autoComplete="off" />
        <TextArea label={t("Jawaban (bahasa Inggris)", "Answer (English)")} name="answerEn" lang="en" defaultValue={english?.answer} maxLength={MAX_ANSWER} rows={8} />
      </fieldset>
    </>
  );
}
