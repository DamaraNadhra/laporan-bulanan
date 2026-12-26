import "server-only";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { ownResult, type OwnResult } from "./own";
import { sendWithin } from "./scheduler";

/** Making the PDF takes a few seconds, and messages to others may go first. */
const PATIENCE_MS = 15_000;

/** Queues with `ask`, sends, and says what became of it. */
export async function sendOwn(viewer: Viewer, ask: () => Promise<number>): Promise<OwnResult> {
  try {
    const id = await ask();
    await sendWithin(PATIENCE_MS);
    return await ownResult(getDb(), viewer, id);
  } catch (error) {
    return { ok: false, title: "PDF belum dikirim", text: messageFor(error) };
  }
}
