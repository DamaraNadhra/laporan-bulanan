"use server";

import type { Text } from "@/lib/language";
import { after } from "next/server";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/current";
import { changeReport } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { signatureSchema } from "@/lib/report/signature";
import { routes } from "@/lib/routes";
import { sendSoon } from "@/lib/whatsapp/scheduler";
import { refFromPath } from "./load";

const revision = z.number().int();
const input = z.discriminatedUnion("type", [
  z.object({ type: z.literal("submit"), revision }),
  z.object({ type: z.literal("pull_back") }),
  z.object({ type: z.literal("pass_on"), to: z.number().int() }),
  z.object({ type: z.literal("approve"), revision, signature: signatureSchema }),
  z.object({ type: z.literal("return"), revision, note: z.string().max(500), notify: z.boolean().optional() }),
]);

export type PageAction = z.infer<typeof input>;

/** Send, "Perbaiki", pass on to a Wakil KI, approve and return. Opening a locked report again belongs to admin. */
export async function changeReportAction(kelompok: string, month: string, action: PageAction): Promise<{ error: Text | null }> {
  const viewer = await requireViewer({ returnTo: routes.report(kelompok, month) });
  try {
    const ref = await refFromPath(viewer, { kelompok, month });
    await changeReport(getDb(), viewer, ref, input.parse(action));
    // The change has queued its WhatsApp message.
    after(sendSoon);
    return { error: null };
  } catch (error) {
    return { error: messageFor(error) };
  }
}
