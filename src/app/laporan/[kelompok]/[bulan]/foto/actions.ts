"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/current";
import { getKelompok } from "@/lib/data/kelompok";
import { removePhoto, setCaption } from "@/lib/data/photos";
import type { ReportRef } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { messageFor, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { parseMonthKey } from "@/lib/time";

export interface ReportAddress {
  kelompok: string;
  bulan: string;
}

async function run(at: ReportAddress, work: (viewer: Viewer, ref: ReportRef) => Promise<void>): Promise<string | null> {
  const viewer = await requireViewer();
  try {
    const month = parseMonthKey(at.bulan);
    if (!month) throw new NotFoundError("Laporan tidak ditemukan.");
    const { id } = await getKelompok(getDb(), viewer, { slug: at.kelompok });
    await work(viewer, { kelompokId: id, month });
  } catch (error) {
    return messageFor(error);
  }
  revalidatePath("/laporan", "layout");
  return null;
}

export async function removePhotoAction(at: ReportAddress, id: number) {
  return run(at, (viewer, ref) => removePhoto(getDb(), viewer, ref, id));
}

export async function captionAction(at: ReportAddress, id: number, caption: string) {
  return run(at, (viewer, ref) => setCaption(getDb(), viewer, ref, id, caption));
}
