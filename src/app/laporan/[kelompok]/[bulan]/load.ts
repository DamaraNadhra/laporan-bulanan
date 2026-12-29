import { both } from "@/lib/language";
import "server-only";
import { notFound } from "next/navigation";
import { getKelompok } from "@/lib/data/kelompok";
import type { ReportRef } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { parseMonthKey } from "@/lib/time";

/** Turns the address into a report. Throws NotFoundError when it is wrong or belongs to another kelompok. */
export async function refFromPath(viewer: Viewer, params: { kelompok: string; bulan: string }): Promise<ReportRef> {
  const month = parseMonthKey(params.bulan);
  if (!month) throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
  const { id } = await getKelompok(getDb(), viewer, { slug: params.kelompok });
  return { kelompokId: id, month };
}

/** For pages: anything this person may not see is a 404. */
export async function orNotFound<T>(load: Promise<T>): Promise<T> {
  try {
    return await load;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
