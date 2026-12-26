"use server";

import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { parseSeveral } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { askForDesaPeriod, type OwnResult } from "@/lib/whatsapp/own";
import { sendOwn } from "@/lib/whatsapp/send-own";

/** Sends the desa report over several months to the number of whoever is signed in. */
export async function sendDesaPeriodAction(rentang: string): Promise<OwnResult> {
  const viewer = await requireViewer({ returnTo: routes.desaPeriod(rentang) });
  return sendOwn(viewer, async () => {
    const range = parseSeveral(rentang);
    if (!range) throw new NotFoundError("Periode tidak ditemukan.");
    return askForDesaPeriod(getDb(), viewer, range);
  });
}
