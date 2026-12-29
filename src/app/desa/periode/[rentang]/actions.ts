"use server";

import type { SendResult } from "@/lib/whatsapp/send-own";
import { both } from "@/lib/language";
import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { parseSeveral } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { askForDesaPeriod } from "@/lib/whatsapp/own";
import { sendOwn } from "@/lib/whatsapp/send-own";

/** Sends the desa report over several months to the number of whoever is signed in. `desa` is the slug admin chose. */
export async function sendDesaPeriodAction(rentang: string, desa?: string): Promise<SendResult> {
  const viewer = await requireViewer({ returnTo: routes.desaPeriod(rentang, desa) });
  return sendOwn(viewer, async () => {
    const range = parseSeveral(rentang);
    if (!range) throw new NotFoundError(both("Periode tidak ditemukan.", "Period not found."));
    return askForDesaPeriod(getDb(), viewer, range, new Date(), desa);
  });
}
