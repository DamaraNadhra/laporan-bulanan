import fs from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { createAccounts, setAccountBlocked, updateAccount } from "@/lib/data/accounts";
import { getAccount, setLanguage } from "@/lib/data/account";
import { getFaq, inEnglish, listAllFaq, listFaq, updateFaq, createFaq } from "@/lib/data/faq";
import { listHistory, record } from "@/lib/data/history";
import { setSystemLocked, setWhatsappSending } from "@/lib/data/settings";
import { faq, users } from "@/lib/db/schema";
import { messageFor, RuleError } from "@/lib/errors";
import { fill, LINES, lineText, NOTES, noteText } from "@/lib/history-lines";
import { both, english, inBoth, indonesian, plural } from "@/lib/language";
import { deadlineText, formatDateTime, monthLabel } from "@/lib/time";
import { eq, sql } from "drizzle-orm";
import { testWorld } from "./helpers";

let w: Awaited<ReturnType<typeof testWorld>>;
beforeEach(async () => {
  w = await testWorld();
});

describe("a text", () => {
  it("is Indonesian until someone chooses English", () => {
    const text = both("Simpan", "Save");
    expect([indonesian(text), english(text), indonesian("Simpan", "Save"), english("Simpan", "Save")]).toEqual(["Simpan", "Save", "Simpan", "Save"]);
    expect(inBoth((t) => t("Sampai", "Until") + ` ${monthLabel({ year: 2027, month: 3 }, t)}`)).toEqual(both("Sampai Maret 2027", "Until March 2027"));
    expect([plural(1, "photo"), plural(3, "photo"), plural(2, "person", "people")]).toEqual(["1 photo", "3 photos", "2 people"]);
  });

  it("writes dates and times the way each language does", () => {
    const deadline = new Date("2027-01-07T12:59:00Z");
    expect(formatDateTime(deadline, "Australia/Sydney")).toBe("Kamis 7 Januari, 23.59");
    expect(formatDateTime(deadline, "Australia/Sydney", english)).toBe("Thursday 7 January, 23:59");
    expect(deadlineText(deadline, new Date("2027-01-04T00:00:00Z"), english)).toBe("Deadline Thursday 7 January, 23:59 Sydney time. 3 days left.");
  });

  it("of an error is in both, so one on screen changes along", () => {
    expect(messageFor(new RuleError("x", both("Tidak bisa.", "Not possible.")))).toEqual({ id: "Tidak bisa.", en: "Not possible." });
  });
});

it("remembers the language with the account, and leaves other accounts alone", async () => {
  await setLanguage(w.db, w.ki, "en");
  const language = async (id: number) => (await w.db.select({ language: users.language }).from(users).where(eq(users.id, id)))[0]?.language;
  expect([await language(w.ki.id), await language(w.penerobos.id)]).toEqual(["en", null]);
  expect((await getAccount(w.db, w.ki)).role).toEqual(both("KI Satu", "KI Satu"));
  await expect(w.db.update(users).set({ language: "fr" as "en" }).where(eq(users.id, w.ki.id))).rejects.toThrow();
});

describe("questions and answers", () => {
  it("all start with an English version", async () => {
    const all = await listAllFaq(w.db, w.admin);
    expect(all.filter((f) => !inEnglish(f)).map((f) => f.question)).toEqual([]);
    const [id, en] = [await listFaq(w.db), await listFaq(w.db, english)];
    expect(en.map((f) => f.id)).toEqual(id.map((f) => f.id));
    expect(en.filter((f, i) => f.question === id[i]?.question || f.answer === id[i]?.answer)).toEqual([]);
  });

  it("show the Indonesian text once admin has changed it, until admin writes the English too", async () => {
    const [f] = await listAllFaq(w.db, w.admin);
    if (!f) throw new Error("no questions");
    const shown = async () => (await listFaq(w.db, english)).find((x) => x.id === f.id);
    const mine = { question: "Pertanyaan baru?", answer: "Jawaban baru." };
    await updateFaq(w.db, w.admin, f.id, mine);
    expect(await shown()).toMatchObject(mine);
    await updateFaq(w.db, w.admin, f.id, { ...mine, questionEn: "New question?", answerEn: "New answer." });
    expect(await shown()).toMatchObject({ question: "New question?", answer: "New answer." });
    expect((await listFaq(w.db)).find((x) => x.id === f.id)).toMatchObject(mine);
  });

  it("do not count as changed when admin only saves our own translation back", async () => {
    const [f] = await listAllFaq(w.db, w.admin);
    const ours = f && inEnglish(f);
    if (!f || !ours) throw new Error("no questions");
    await updateFaq(w.db, w.admin, f.id, { question: f.question, answer: f.answer, questionEn: ours.question, answerEn: ours.answer });
    expect(await getFaq(w.db, w.admin, f.id)).toEqual(f);
    expect((await listHistory(w.db, w.admin)).entries).toEqual([]);
  });

  it("say that WhatsApp follows the language, but not where admin wrote something else", async () => {
    const question = "Bagaimana mengganti bahasa aplikasi?";
    const migration = fs.readFileSync("drizzle/0013_whatsapp_ikut_bahasa.sql", "utf8");
    const old = /AND "answer" = '([^']+)';/.exec(migration)?.[1] ?? "";
    const now = async (t = indonesian) => (await listFaq(w.db, t)).find((f) => f.question === (t === english ? "How do I change the language of the app?" : question))?.answer;
    const fixed = await now();
    expect(fixed).toMatch(/Pesan WhatsApp untuk Anda ikut memakai bahasa ini/);
    expect(await now(english)).toMatch(/WhatsApp messages to you use this language too/);

    const after = async (values: Partial<typeof faq.$inferInsert>) => {
      await w.db.update(faq).set(values).where(eq(faq.question, question));
      await w.db.execute(sql.raw(migration));
      return now();
    };
    expect(old).toMatch(/pesan WhatsApp tetap berbahasa Indonesia/);
    expect(await after({ answer: old })).toBe(fixed);
    expect(await after({ answer: `${old} Tanya admin.` })).toBe(`${old} Tanya admin.`);
    expect(await after({ answer: old, questionEn: "Language?", answerEn: "Press the flag." })).toBe(old);
  });

  it("need both halves of the English, or neither", async () => {
    await expect(createFaq(w.db, w.admin, { question: "Apa?", answer: "Itu.", questionEn: "What?" })).rejects.toMatchObject({
      text: { en: "Fill in both the question and the answer in English, or leave both empty." },
    });
  });
});

describe("admin's history in English", () => {
  const read = async (t = english) => (await listHistory(w.db, w.admin, 1, 50, t)).entries.map((e) => [e.what, e.note]);

  it("has every line and note, and gives the names back", () => {
    for (const [id, en] of Object.entries(LINES)) {
      const names = ["satu-a", "dua b"];
      expect(lineText(fill(id, names), english), id).toBe(fill(en, names));
      expect(lineText(fill(id, names)), id).toBe(fill(id, names));
    }
    for (const id of Object.keys(NOTES)) expect(noteText("menutup x", fill(id, ["a", "b"]), english), id).not.toBe(fill(id, ["a", "b"]));
  });

  it("puts months, moments and kinds of notulen in English, also in lines stored long ago", () => {
    expect(lineText("mengubah batas kirim Desember 2026", english)).toBe("changed the deadline of December 2026");
    expect(noteText("mengubah batas kirim Desember 2026", "Menjadi Kamis 7 Januari, 23.59 waktu Sydney.", english)).toBe("Now Thursday 7 January, 23:59 Sydney time.");
    expect(noteText("mengubah batas kirim bawaan", "Menjadi tanggal 3 bulan berikutnya, 21.00 waktu Sydney.", english)).toBe("Now the 3rd of the next month, 21:00 Sydney time.");
    expect(lineText("mengunggah notulen Pleno desa-kelompok Mei 2027", english)).toBe("uploaded the notulen Desa-kelompok plenary May 2027");
    expect(lineText("sesuatu yang lain", english)).toBe("sesuatu yang lain");
  });

  it("translates what the app wrote, and never what a person typed", async () => {
    const [made] = await createAccounts(w.db, w.admin, [{ level: "kelompok", role: "pengurus", kelompokId: w.satu.id, desaId: null, name: "Nama Contoh", phone: "" }]);
    if (!made) throw new Error("no account");
    await updateAccount(w.db, w.admin, made.id, { level: "kelompok", role: "ku", kelompokId: w.dua.id, desaId: null, name: "Nama Lain", phone: "0400 000 000" });
    await setAccountBlocked(w.db, w.admin, made.id, true);
    await setSystemLocked(w.db, w.admin, true, { reason: "Untuk rapat." });
    await setWhatsappSending(w.db, w.admin, true);
    await record(w.db, w.admin, "menambah tanya jawab", [], "Sampai kapan.");
    const lines = await read();
    expect(lines).toEqual([
      ["added a question and answer", "Sampai kapan."],
      ["turned on WhatsApp notifications", null],
      ["locked the system", "Untuk rapat."],
      [expect.stringMatching(/^blocked the account ku-dua/), "Belongs to Nama Lain."],
      [`changed the account ${made.username}`, expect.stringMatching(/^Name is now Nama Lain\. Role is now KU Dua, user ID ku-dua\S*\. Phone number changed\.$/)],
      [`created the account ${made.username}`, "For Nama Contoh."],
    ]);
    expect((await read(indonesian))[2]).toEqual(["mengunci sistem", "Untuk rapat."]);
  });
});
