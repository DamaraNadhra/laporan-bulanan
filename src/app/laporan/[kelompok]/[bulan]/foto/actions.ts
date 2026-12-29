"use server";

import { both, type Text } from "@/lib/language";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/current";
import { getKelompok } from "@/lib/data/kelompok";
import { describePhoto, removePhoto } from "@/lib/data/photos";
import type { ReportRef } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { messageFor, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { ALL_ITEMS } from "@/lib/report/types";
import { parseMonthKey } from "@/lib/time";

export interface ReportAddress {
  kelompok: string;
  bulan: string;
}

async function run(at: ReportAddress, work: (viewer: Viewer, ref: ReportRef) => Promise<void>): Promise<Text | null> {
  const viewer = await requireViewer();
  try {
    const month = parseMonthKey(at.bulan);
    if (!month) throw new NotFoundError(both("Laporan tidak ditemukan.", "Report not found."));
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

const description = z.object({ caption: z.string(), item: z.enum(ALL_ITEMS).nullable() });

export async function describePhotoAction(at: ReportAddress, id: number, input: z.infer<typeof description>) {
  return run(at, (viewer, ref) => describePhoto(getDb(), viewer, ref, id, description.parse(input)));
}
