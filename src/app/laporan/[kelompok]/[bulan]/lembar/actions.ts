"use server";

import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { sendOwn } from "@/lib/whatsapp/send-own";
import { askForReport, type OwnResult } from "@/lib/whatsapp/own";
import { refFromPath } from "../load";

/** Sends this report's PDF to the number of whoever is signed in. */
export async function sendSheetAction(kelompok: string, bulan: string): Promise<OwnResult> {
  const viewer = await requireViewer({ returnTo: routes.sheet(kelompok, bulan) });
  return sendOwn(viewer, async () => askForReport(getDb(), viewer, await refFromPath(viewer, { kelompok, bulan })));
}
