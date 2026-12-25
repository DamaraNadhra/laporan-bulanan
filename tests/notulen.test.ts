import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { deleteNotulen, listNotulen, listNotulenYears, openNotulen, uploadNotulen, type NotulenInput } from "@/lib/data/notulen";
import { notulen } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { isPdf, MAX_PDF_BYTES, textPdf } from "@/lib/notulen/pdf";
import { openFile, saveFile } from "@/lib/storage";
import { addUser, testWorld } from "./helpers";

let w: Awaited<ReturnType<typeof testWorld>>;
let forAll: number;
let only4s: number;
let onlyDaerah: number;
const pdf = textPdf(["Contoh"]);
const upload = (viewer: typeof w.desa, part: Partial<NotulenInput> = {}, bytes = pdf) =>
  uploadNotulen(w.db, viewer, { type: "pleno_desa_kelompok", year: 2027, month: 3, title: "Pleno", ...part }, { name: "a.pdf", bytes });

beforeAll(async () => {
  w = await testWorld();
  forAll = await upload(w.desa);
  only4s = await upload(w.desa, { type: "4s_desa", month: 2 });
  onlyDaerah = await upload(w.admin, { type: "pleno_daerah_desa", year: 2026, month: 12 });
});

it("tells a PDF by its content", () => {
  const text = (s: string) => new TextEncoder().encode(s);
  expect(isPdf(pdf)).toBe(true);
  expect(isPdf(text("<html>%PDF-1.4 startxref 1 %%EOF"))).toBe(false);
  expect(isPdf(text("%PDF-1.4 cut off"))).toBe(false);
  expect(isPdf(pdf.subarray(0, pdf.length - 20))).toBe(false);
  expect(isPdf(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
  expect(isPdf(new Uint8Array())).toBe(false);
});

describe("a desa notulen", () => {
  it("does not exist for any kelompok role, in the list or by its number", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      expect((await listNotulen(w.db, viewer)).map((n) => n.id)).toEqual([forAll]);
      expect(await listNotulen(w.db, viewer, { type: "4s_desa" })).toEqual([]);
      expect(await listNotulenYears(w.db, viewer)).toEqual([2027]);
      for (const id of [only4s, onlyDaerah, 9999]) await expect(openNotulen(w.db, viewer, id)).rejects.toThrow(NotFoundError);
      await expect(deleteNotulen(w.db, viewer, only4s)).rejects.toThrow(NotFoundError);
      expect(Buffer.from(await new Response((await openNotulen(w.db, viewer, forAll)).stream).arrayBuffer())).toEqual(Buffer.from(pdf));
    }
  });

  it("opens for desa, KU desa and admin", async () => {
    const kuDesa = await addUser(w.db, "ku-desa", { level: "desa", role: "ku" });
    for (const viewer of [w.desa, kuDesa, w.admin]) {
      expect((await listNotulen(w.db, viewer)).map((n) => n.id)).toEqual([forAll, only4s, onlyDaerah]);
      for (const id of [only4s, onlyDaerah]) await expect((await openNotulen(w.db, viewer, id)).stream.cancel()).resolves.toBeUndefined();
    }
  });
});

it("filters by month, year and type", async () => {
  const ids = async (filter: Parameters<typeof listNotulen>[2]) => (await listNotulen(w.db, w.desa, filter)).map((n) => n.id);
  expect(await ids({ year: 2027 })).toEqual([forAll, only4s]);
  expect(await ids({ year: 2027, month: 2 })).toEqual([only4s]);
  expect(await ids({ month: 12 })).toEqual([onlyDaerah]);
  expect(await ids({ type: "pleno_desa_kelompok" })).toEqual([forAll]);
});

describe("uploading", () => {
  it("is for desa and admin", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) await expect(upload(viewer)).rejects.toThrow(ForbiddenError);
  });

  it("refuses files that are not a PDF or too big, and missing fields", async () => {
    const before = (await w.db.select().from(notulen)).length;
    await expect(upload(w.desa, {}, new TextEncoder().encode("bukan pdf"))).rejects.toThrow("bukan PDF");
    await expect(upload(w.desa, {}, new Uint8Array())).rejects.toThrow("Pilih berkas");
    await expect(upload(w.desa, {}, new Uint8Array(MAX_PDF_BYTES + 1))).rejects.toThrow("MB");
    await expect(upload(w.desa, { title: "  " })).rejects.toThrow("judulnya");
    await expect(upload(w.desa, { month: 13 })).rejects.toThrow("bulannya");
    await expect(upload(w.desa, { type: "lain" as "4s_desa" })).rejects.toThrow("jenis");
    expect(await w.db.select().from(notulen)).toHaveLength(before);
  });
});

it("is deleted with its file, by whoever uploaded it or admin", async () => {
  const id = await upload(w.desa, { year: 2025 });
  const [row] = await w.db.select().from(notulen).where(eq(notulen.id, id));
  const other = await addUser(w.db, "pengurus-desa-b", { level: "desa", role: "pengurus" });
  await expect(deleteNotulen(w.db, other, id)).rejects.toThrow(ForbiddenError);
  await expect(deleteNotulen(w.db, w.penerobos, id)).rejects.toThrow(ForbiddenError);
  await deleteNotulen(w.db, w.desa, id);
  expect(await openFile(row?.storageKey ?? "")).toBeNull();
  await expect(openNotulen(w.db, w.desa, id)).rejects.toThrow(NotFoundError);
});

it("never leaves the storage folder", async () => {
  for (const key of ["../secret.pdf", "notulen/../../x.pdf", "/etc/passwd", "notulen/a/b.pdf"]) {
    await expect(openFile(key)).rejects.toThrow("Not a storage key");
    await expect(saveFile(key, pdf)).rejects.toThrow("Not a storage key");
  }
});
