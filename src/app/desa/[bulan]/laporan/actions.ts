"use server";

import type { SendResult } from "@/lib/whatsapp/send-own";
import { both } from "@/lib/language";
import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { routes } from "@/lib/routes";
import { parseMonthKey } from "@/lib/time";
import { sendOwn } from "@/lib/whatsapp/send-own";
import { askForDesa } from "@/lib/whatsapp/own";

/** Sends the desa report's PDF to the number of whoever is signed in. `desa` is the slug admin chose. */
export async function sendDesaAction(bulan: string, desa?: string): Promise<SendResult> {
  const viewer = await requireViewer({ returnTo: routes.desaReport(bulan, desa) });
  return sendOwn(viewer, async () => {
    const month = parseMonthKey(bulan);
    if (!month) throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
    return askForDesa(getDb(), viewer, month, new Date(), desa);
  });
}
