"use server";

import { requireViewer } from "@/lib/auth/current";
import { getKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { parseSeveral } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { askForPeriod, type OwnResult } from "@/lib/whatsapp/own";
import { sendOwn } from "@/lib/whatsapp/send-own";

/** Sends this report's PDF to the number of whoever is signed in. */
export async function sendPeriodAction(kelompok: string, rentang: string): Promise<OwnResult> {
  const viewer = await requireViewer({ returnTo: routes.period(kelompok, rentang) });
  return sendOwn(viewer, async () => {
    const range = parseSeveral(rentang);
    if (!range) throw new NotFoundError("Periode tidak ditemukan.");
    const { id } = await getKelompok(getDb(), viewer, { slug: kelompok });
    return askForPeriod(getDb(), viewer, { kelompokId: id, range });
  });
}
