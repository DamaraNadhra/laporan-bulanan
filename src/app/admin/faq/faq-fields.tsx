import { TextArea, TextField } from "@/components/ui/field";
import { MAX_ANSWER, MAX_QUESTION } from "@/lib/faq";

export function FaqFields({ question = "", answer = "" }: { question?: string; answer?: string }) {
  return (
    <>
      <TextField label="Pertanyaan" name="question" defaultValue={question} maxLength={MAX_QUESTION} autoComplete="off" required />
      <TextArea label="Jawaban" name="answer" defaultValue={answer} maxLength={MAX_ANSWER} rows={8} hint="Baris baru ikut tampil. Jangan menulis kata sandi di sini." required />
    </>
  );
}
