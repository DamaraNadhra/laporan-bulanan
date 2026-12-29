import { readFileSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createFaq, deleteFaq, getFaq, hideFaq, listAllFaq, listFaq, moveFaq, updateFaq } from "@/lib/data/faq";
import { listHistory } from "@/lib/data/history";
import { faq } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { MAX_ANSWER, MAX_QUESTION } from "@/lib/faq";
import { testWorld } from "./helpers";

let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
});

const questions = async () => (await listFaq(w.db)).map((f) => f.question);
const first = async () => {
  const [f] = await listAllFaq(w.db, w.admin);
  if (!f) throw new Error("no questions");
  return f;
};

it("starts with answers for a new server", async () => {
  const all = await listFaq(w.db);
  expect(all.length).toBeGreaterThanOrEqual(10);
  for (const word of ["mengisi", "mengirim", "memperbaikinya", "KI", "terkunci", "kata sandi", "foto", "notulen", "beberapa bulan"]) {
    expect(all.some((f) => f.question.includes(word)), word).toBe(true);
  }
});

it("explains the WhatsApp code for a forgotten password, unless admin wrote another answer", async () => {
  const question = "Bagaimana kalau saya lupa kata sandi?";
  const answer = async () => (await listFaq(w.db)).find((f) => f.question === question)?.answer;
  expect(await answer()).toContain("Kode 6 angka dikirim ke WhatsApp");

  const update = readFileSync("drizzle/0008_lupa_sandi.sql", "utf8").split("--> statement-breakpoint").find((s) => s.includes('UPDATE "faq"')) ?? "";
  await w.db.update(faq).set({ answer: "Telepon admin." }).where(eq(faq.question, question));
  await w.db.execute(sql.raw(update));
  expect(await answer()).toBe("Telepon admin.");
});

it("adds at the end, changes, hides, shows and deletes, and writes it in the history", async () => {
  const id = await createFaq(w.db, w.admin, { question: "  Kapan   pleno? ", answer: " Awal bulan.\r\n\r\nLihat undangan. " });
  expect((await listFaq(w.db)).at(-1)).toEqual({ id, question: "Kapan pleno?", answer: "Awal bulan.\n\nLihat undangan." });

  await updateFaq(w.db, w.admin, id, { question: "Kapan pleno desa?", answer: "Awal bulan." });
  expect(await getFaq(w.db, w.admin, id)).toMatchObject({ question: "Kapan pleno desa?", answer: "Awal bulan.", updatedBy: w.admin.id });

  await hideFaq(w.db, w.admin, id, true);
  expect(await questions()).not.toContain("Kapan pleno desa?");
  expect((await listAllFaq(w.db, w.admin)).at(-1)).toMatchObject({ id, hidden: true });
  await hideFaq(w.db, w.admin, id, false);
  expect(await questions()).toContain("Kapan pleno desa?");

  await deleteFaq(w.db, w.admin, id);
  await expect(getFaq(w.db, w.admin, id)).rejects.toThrow(NotFoundError);
  expect((await listHistory(w.db, w.admin)).entries.map((e) => e.what)).toEqual([
    "menghapus tanya jawab",
    "menampilkan lagi tanya jawab",
    "menyembunyikan tanya jawab",
    "mengubah tanya jawab",
    "menambah tanya jawab",
  ]);
});

it("moves one place at a time and stops at the ends", async () => {
  const before = await questions();
  const { id } = await first();
  await moveFaq(w.db, w.admin, id, -1);
  expect(await questions()).toEqual(before);
  await moveFaq(w.db, w.admin, id, 1);
  expect(await questions()).toEqual([before[1], before[0], ...before.slice(2)]);
  await expect(moveFaq(w.db, w.admin, 99_999, 1)).rejects.toThrow(NotFoundError);
});

it("refuses empty and too long text in words people understand", async () => {
  const add = (question: string, answer: string) => createFaq(w.db, w.admin, { question, answer });
  await expect(add("  ", "Ya.")).rejects.toThrow("Tulis pertanyaannya.");
  await expect(add("Apa?", " \n ")).rejects.toThrow("Tulis jawabannya.");
  await expect(add("a".repeat(MAX_QUESTION + 1), "Ya.")).rejects.toThrow("paling panjang 150");
  await expect(add("Apa?", "a".repeat(MAX_ANSWER + 1))).rejects.toThrow("paling panjang 1500");
  await add("a".repeat(MAX_QUESTION), "a".repeat(MAX_ANSWER));
});

describe("everyone but admin", () => {
  it("only reads", async () => {
    const { id } = await first();
    const text = { question: "Apa?", answer: "Ya." };
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
      await expect(listAllFaq(w.db, viewer)).rejects.toThrow(ForbiddenError);
      await expect(getFaq(w.db, viewer, id)).rejects.toThrow(ForbiddenError);
      await expect(createFaq(w.db, viewer, text)).rejects.toThrow(ForbiddenError);
      await expect(updateFaq(w.db, viewer, id, text)).rejects.toThrow(ForbiddenError);
      await expect(hideFaq(w.db, viewer, id, true)).rejects.toThrow(ForbiddenError);
      await expect(moveFaq(w.db, viewer, id, 1)).rejects.toThrow(ForbiddenError);
      await expect(deleteFaq(w.db, viewer, id)).rejects.toThrow(ForbiddenError);
    }
  });
});
