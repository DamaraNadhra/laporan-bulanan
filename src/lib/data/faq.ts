import { startingEnglish } from "@/lib/faq-english";
import { inputError } from "@/lib/input-error";
import { both, indonesian, type Translate } from "@/lib/language";
import { asc, eq, max } from "drizzle-orm";
import { z } from "zod";
import { faq, type Faq } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError } from "@/lib/errors";
import { MAX_ANSWER, MAX_QUESTION } from "@/lib/faq";
import { assertAllowed, canManageFaq, type Viewer } from "@/lib/permissions";
import { record } from "./history";

const inOrder = [asc(faq.sortOrder), asc(faq.id)];

/** What everyone reads. Hidden ones stay out, for admin too, so admin sees what the others see. */
export async function listFaq(db: Db, t: Translate = indonesian): Promise<Pick<Faq, "id" | "question" | "answer">[]> {
  const rows = await db.select().from(faq).where(eq(faq.hidden, false)).orderBy(...inOrder);
  return rows.map((row) => {
    const { question, answer } = (t.lang === "en" && inEnglish(row)) || row;
    return { id: row.id, question, answer };
  });
}

/** What admin wrote in English, else our own translation while the Indonesian text is still the one we started with. Null when there is none. */
export function inEnglish({ question, answer, questionEn, answerEn }: Faq) {
  if (questionEn && answerEn) return { question: questionEn, answer: answerEn };
  return startingEnglish(question, answer);
}

/** All of them, hidden ones included. */
export async function listAllFaq(db: Db, viewer: Viewer): Promise<Faq[]> {
  assertAllowed(canManageFaq(viewer));
  return db.select().from(faq).orderBy(...inOrder);
}

export async function getFaq(db: Db, viewer: Viewer, id: number): Promise<Faq> {
  assertAllowed(canManageFaq(viewer));
  const [row] = Number.isSafeInteger(id) && id < 2 ** 31 ? await db.select().from(faq).where(eq(faq.id, id)) : [];
  if (!row) throw new NotFoundError(both("Tanya jawab ini tidak ada lagi.", "This question no longer exists."));
  return row;
}

const WRONG = {
  question: both("Tulis pertanyaannya.", "Write the question."),
  questionLong: both(`Pertanyaan paling panjang ${MAX_QUESTION} huruf.`, `A question can be ${MAX_QUESTION} letters at most.`),
  answer: both("Tulis jawabannya.", "Write the answer."),
  answerLong: both(`Jawaban paling panjang ${MAX_ANSWER} huruf.`, `An answer can be ${MAX_ANSWER} letters at most.`),
  half: both("Isi pertanyaan dan jawabannya dalam bahasa Inggris, atau kosongkan keduanya.", "Fill in both the question and the answer in English, or leave both empty."),
};

const line = z.string().transform((s) => s.trim().replace(/\s+/g, " "));
const lines = z.string().transform((s) => s.replace(/\r\n?/g, "\n").trim());
const input = z
  .object({
    question: line.pipe(z.string().min(1, WRONG.question.id).max(MAX_QUESTION, WRONG.questionLong.id)),
    answer: lines.pipe(z.string().min(1, WRONG.answer.id).max(MAX_ANSWER, WRONG.answerLong.id)),
    questionEn: line.pipe(z.string().max(MAX_QUESTION, WRONG.questionLong.id)).default(""),
    answerEn: lines.pipe(z.string().max(MAX_ANSWER, WRONG.answerLong.id)).default(""),
  })
  .refine((f) => !f.questionEn === !f.answerEn, WRONG.half.id)
  .transform(({ questionEn, answerEn, ...f }) => ({ ...f, questionEn: questionEn || null, answerEn: answerEn || null }));
export type FaqInput = z.input<typeof input>;

function check(values: FaqInput) {
  const parsed = input.safeParse(values);
  if (!parsed.success) throw inputError(parsed.error, WRONG);
  const { questionEn, answerEn, ...text } = parsed.data;
  // Our own translation goes along with the Indonesian text by itself, until one of them is changed.
  const ours = startingEnglish(text.question, text.answer);
  return ours && ours.question === questionEn && ours.answer === answerEn ? { ...text, questionEn: null, answerEn: null } : parsed.data;
}

/** Added at the end. */
export async function createFaq(db: Db, viewer: Viewer, values: FaqInput): Promise<number> {
  assertAllowed(canManageFaq(viewer));
  const text = check(values);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ n: max(faq.sortOrder) }).from(faq);
    const [row] = await tx
      .insert(faq)
      .values({ ...text, sortOrder: (last?.n ?? -1) + 1, updatedBy: viewer.id })
      .returning({ id: faq.id });
    if (!row) throw new Error("The question could not be stored");
    await record(tx, viewer, "menambah tanya jawab", [], text.question);
    return row.id;
  });
}

export async function updateFaq(db: Db, viewer: Viewer, id: number, values: FaqInput) {
  const before = await getFaq(db, viewer, id);
  const text = check(values);
  if ((["question", "answer", "questionEn", "answerEn"] as const).every((key) => text[key] === before[key])) return;
  await db.transaction(async (tx) => {
    await tx.update(faq).set({ ...text, updatedBy: viewer.id, updatedAt: new Date() }).where(eq(faq.id, id));
    await record(tx, viewer, "mengubah tanya jawab", [], text.question);
  });
}

export async function hideFaq(db: Db, viewer: Viewer, id: number, hidden: boolean) {
  const before = await getFaq(db, viewer, id);
  if (before.hidden === hidden) return;
  await db.transaction(async (tx) => {
    await tx.update(faq).set({ hidden, updatedBy: viewer.id, updatedAt: new Date() }).where(eq(faq.id, id));
    await record(tx, viewer, hidden ? "menyembunyikan tanya jawab" : "menampilkan lagi tanya jawab", [], before.question);
  });
}

/** One place up or down. */
export async function moveFaq(db: Db, viewer: Viewer, id: number, by: -1 | 1) {
  assertAllowed(canManageFaq(viewer));
  await db.transaction(async (tx) => {
    const order = (await tx.select({ id: faq.id }).from(faq).orderBy(...inOrder).for("update")).map((f) => f.id);
    const from = order.indexOf(id);
    if (from < 0) throw new NotFoundError(both("Tanya jawab ini tidak ada lagi.", "This question no longer exists."));
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(from, 1));
    for (const [sortOrder, each] of order.entries()) await tx.update(faq).set({ sortOrder }).where(eq(faq.id, each));
  });
}

export async function deleteFaq(db: Db, viewer: Viewer, id: number) {
  const before = await getFaq(db, viewer, id);
  await db.transaction(async (tx) => {
    await tx.delete(faq).where(eq(faq.id, id));
    await record(tx, viewer, "menghapus tanya jawab", [], before.question);
  });
}
