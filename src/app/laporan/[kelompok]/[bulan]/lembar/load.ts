import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getSheet } from "@/lib/data/sheet";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { parseMonthKey } from "@/lib/time";

/** The report for this address and who is looking, or a 404 when they may not know it exists. */
export async function loadSheet(params: Promise<{ kelompok: string; bulan: string }>, now: Date) {
  const viewer = await requireViewer();
  const { kelompok, bulan } = await params;
  const month = parseMonthKey(bulan);
  if (!month) notFound();
  try {
    return { viewer, sheet: await getSheet(getDb(), viewer, kelompok, month, now) };
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
