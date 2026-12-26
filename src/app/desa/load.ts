import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getDesaMonth } from "@/lib/data/desa";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { canViewDesa } from "@/lib/permissions";
import { parseMonthKey } from "@/lib/time";

/**
 * Who is looking and at which month. A 404 for a kelompok account, or for a month that does not exist.
 * `page` is where people land after logging in.
 */
export async function openDesa(params: Promise<{ bulan: string }>, page: (month: string) => string) {
  const { bulan } = await params;
  const viewer = await requireViewer({ returnTo: page(bulan), printable: true });
  const month = parseMonthKey(bulan);
  if (!month || !canViewDesa(viewer)) notFound();
  return { viewer, month };
}

/** The same with every kelompok's figures. */
export async function loadDesaMonth(params: Promise<{ bulan: string }>, page: (month: string) => string, now: Date) {
  const { viewer, month } = await openDesa(params, page);
  try {
    return { viewer, data: await getDesaMonth(getDb(), viewer, month, now) };
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
