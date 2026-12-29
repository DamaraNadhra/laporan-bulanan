import { inputError } from "@/lib/input-error";
import { both } from "@/lib/language";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { desa, notulen, notulenType, users, type NotulenType, type NotulenVisibility } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { NOTULEN_LABEL } from "@/lib/labels";
import { isPdf, MAX_PDF_BYTES } from "@/lib/notulen/pdf";
import { assertAllowed, canDeleteNotulen, canUploadNotulen, canViewNotulen, desaScope, notulenScope, type Viewer } from "@/lib/permissions";
import { assertUnlocked } from "@/lib/settings";
import { deleteFile, openFile, saveFile } from "@/lib/storage";
import { monthLabel } from "@/lib/time";
import { pickDesa } from "./desa-list";
import { record } from "./history";

/** Who may see a kind of notulen. Not a choice at upload, so nobody can share a desa one by accident. */
export const NOTULEN_VISIBILITY: Record<NotulenType, NotulenVisibility> = {
  pleno_desa_kelompok: "all",
  "4s_desa": "desa",
  pleno_daerah_desa: "desa",
};

export interface NotulenItem {
  id: number;
  desa: string;
  type: NotulenType;
  visibility: NotulenVisibility;
  year: number;
  month: number;
  title: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: Date;
  canDelete: boolean;
}

/** What this person may see, newest month first. */
export async function listNotulen(
  db: Db,
  viewer: Viewer,
  filter: { year?: number; month?: number; type?: NotulenType } = {},
): Promise<NotulenItem[]> {
  const rows = await db
    .select({ n: notulen, uploader: users.name, desa: desa.name })
    .from(notulen)
    .innerJoin(desa, eq(desa.id, notulen.desaId))
    .innerJoin(users, eq(users.id, notulen.uploadedBy))
    .where(
      and(
        notulenScope(viewer, notulen.visibility),
        desaScope(viewer, notulen.desaId),
        filter.year ? eq(notulen.year, filter.year) : undefined,
        filter.month ? eq(notulen.month, filter.month) : undefined,
        filter.type ? eq(notulen.type, filter.type) : undefined,
      ),
    )
    .orderBy(desc(notulen.year), desc(notulen.month), desc(notulen.id));
  return rows.map(({ n, uploader, desa: place }) => ({
    id: n.id,
    desa: place,
    type: n.type,
    visibility: n.visibility,
    year: n.year,
    month: n.month,
    title: n.title,
    sizeBytes: n.sizeBytes,
    uploadedBy: uploader,
    createdAt: n.createdAt,
    canDelete: canDeleteNotulen(viewer, n.uploadedBy),
  }));
}

/** Years that have a notulen this person may see, newest first. */
export async function listNotulenYears(db: Db, viewer: Viewer): Promise<number[]> {
  const rows = await db
    .selectDistinct({ year: notulen.year })
    .from(notulen)
    .where(and(notulenScope(viewer, notulen.visibility), desaScope(viewer, notulen.desaId)))
    .orderBy(desc(notulen.year));
  return rows.map((r) => r.year);
}

/** Throws NotFoundError for one this person may not see, the same as for one that does not exist. */
async function getRow(db: Db, viewer: Viewer, id: number) {
  const [row] = await db.select().from(notulen).where(and(eq(notulen.id, id), desaScope(viewer, notulen.desaId)));
  if (!row || !canViewNotulen(viewer, row.visibility)) throw new NotFoundError(both("Notulen tidak ditemukan.", "Notulen not found."));
  return row;
}

/** The PDF itself. The only way to a file, so a direct link is checked like the list. */
export async function openNotulen(db: Db, viewer: Viewer, id: number) {
  const row = await getRow(db, viewer, id);
  const file = await openFile(row.storageKey);
  if (!file) throw new NotFoundError(both("Berkas notulen ini tidak ada lagi.", "The file of this notulen is no longer there."));
  return { ...file, title: row.title };
}

const WRONG = {
  type: both("Pilih jenis notulen.", "Choose the kind of notulen."),
  year: both("Pilih tahunnya.", "Choose the year."),
  month: both("Pilih bulannya.", "Choose the month."),
  title: both("Tulis judulnya.", "Write the title."),
  titleLong: both("Judulnya paling panjang 120 huruf.", "The title can be 120 letters at most."),
};

const input = z.object({
  type: z.enum(notulenType.enumValues, WRONG.type.id),
  year: z.number(WRONG.year.id).int().min(2000, WRONG.year.id).max(2100, WRONG.year.id),
  month: z.number(WRONG.month.id).int().min(1, WRONG.month.id).max(12, WRONG.month.id),
  title: z.string(WRONG.title.id).trim().min(1, WRONG.title.id).max(120, WRONG.titleLong.id),
});
/** `desaId` is for admin. Desa uploads for itself. */
export type NotulenInput = z.input<typeof input> & { desaId?: number | null };

export async function uploadNotulen(
  db: Db,
  viewer: Viewer,
  values: NotulenInput,
  file: { name: string; bytes: Uint8Array },
): Promise<number> {
  assertAllowed(canUploadNotulen(viewer));
  await assertUnlocked(db, viewer);
  const parsed = input.safeParse(values);
  if (!parsed.success) throw inputError(parsed.error, WRONG);
  const { id: desaId } = await pickDesa(db, viewer, values.desaId);
  if (!file.bytes.length) throw new RuleError("empty", both("Pilih berkas PDF-nya.", "Choose the PDF file."));
  if (file.bytes.length > MAX_PDF_BYTES) throw new RuleError("too_big", both(`PDF paling besar ${MAX_PDF_BYTES / 1024 / 1024} MB.`, `A PDF can be ${MAX_PDF_BYTES / 1024 / 1024} MB at most.`));
  if (!isPdf(file.bytes)) throw new RuleError("not_pdf", both("Berkas ini bukan PDF atau rusak. Simpan dulu sebagai PDF, lalu coba lagi.", "This file is not a PDF or is damaged. Save it as a PDF first, then try again."));

  const storageKey = `notulen/${randomUUID()}.pdf`;
  await saveFile(storageKey, file.bytes);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(notulen)
        .values({
          ...parsed.data,
          desaId,
          visibility: NOTULEN_VISIBILITY[parsed.data.type],
          storageKey,
          originalName: file.name.slice(0, 200) || "notulen.pdf",
          sizeBytes: file.bytes.length,
          uploadedBy: viewer.id,
        })
        .returning({ id: notulen.id });
      if (!row) throw new Error("Notulen could not be saved");
      await record(tx, viewer, "mengunggah notulen {}", [`${NOTULEN_LABEL[parsed.data.type].id} ${monthLabel(parsed.data)}`], parsed.data.title);
      return row.id;
    });
  } catch (error) {
    await deleteFile(storageKey);
    throw error;
  }
}

export async function deleteNotulen(db: Db, viewer: Viewer, id: number) {
  const row = await getRow(db, viewer, id);
  assertAllowed(canDeleteNotulen(viewer, row.uploadedBy));
  await assertUnlocked(db, viewer);
  await db.transaction(async (tx) => {
    await tx.delete(notulen).where(eq(notulen.id, id));
    await record(tx, viewer, "menghapus notulen {}", [`${NOTULEN_LABEL[row.type].id} ${monthLabel(row)}`], row.title);
  });
  await deleteFile(row.storageKey);
}
