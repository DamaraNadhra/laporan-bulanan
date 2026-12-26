"use server";

import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { routes } from "@/lib/routes";
import { parseMonthKey } from "@/lib/time";
import { sendOwn } from "@/lib/whatsapp/send-own";
import { askForDesa, type OwnResult } from "@/lib/whatsapp/own";

/** Sends the desa report's PDF to the number of whoever is signed in. `desa` is the slug admin chose. */
export async function sendDesaAction(bulan: string, desa?: string): Promise<OwnResult> {
  const viewer = await requireViewer({ returnTo: routes.desaReport(bulan, desa) });
  return sendOwn(viewer, async () => {
    const month = parseMonthKey(bulan);
    if (!month) throw new NotFoundError("Bulan tidak ditemukan.");
    return askForDesa(getDb(), viewer, month, new Date(), desa);
  });
}
