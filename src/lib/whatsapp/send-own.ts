import "server-only";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { both, english, indonesian, type Text } from "@/lib/language";
import type { Viewer } from "@/lib/permissions";
import { ownResult } from "./own";
import { sendWithin } from "./scheduler";

/** Making the PDF takes a few seconds, and messages to others may go first. */
const PATIENCE_MS = 15_000;

/** What the person reads. In both languages, because it stays on screen when they switch. */
export interface SendResult {
  ok: boolean;
  title: Text;
  text: Text;
}

/** Queues with `ask`, sends, and says what became of it. */
export async function sendOwn(viewer: Viewer, ask: () => Promise<number>): Promise<SendResult> {
  try {
    const id = await ask();
    await sendWithin(PATIENCE_MS);
    const now = new Date();
    const [first, second] = [await ownResult(getDb(), viewer, id, now, indonesian), await ownResult(getDb(), viewer, id, now, english)];
    return { ok: first.ok, title: both(first.title, second.title), text: both(first.text, second.text) };
  } catch (error) {
    return { ok: false, title: both("PDF belum dikirim", "The PDF has not been sent"), text: messageFor(error) };
  }
}
