import { desc, eq, like } from "drizzle-orm";
import { messageOutbox, reportEvents } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { getKelompok } from "@/lib/data/kelompok";
import { assertCanViewKelompok, type Viewer } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { hasAppUrl, recipients } from "./notices";
import { switchKey } from "./switches";
import type { WhatsApp } from "./types";

/** A page does not wait longer than this for WAHA. */
const PATIENCE_MS = 1_500;

/** For a page that only wants to know yes or no. No answer in time counts as no. */
export async function isConnected(whatsapp: WhatsApp): Promise<boolean> {
  const late = new Promise<null>((done) => setTimeout(done, PATIENCE_MS, null));
  return (await Promise.race([whatsapp.connection(), late]))?.state === "working";
}

/** Whether a message made now would go out now. */
export async function canSendNow(db: Db, whatsapp: WhatsApp): Promise<boolean> {
  return hasAppUrl() && (await getSettings(db)).whatsappSending && isConnected(whatsapp);
}

export type NotTold = "sending_off" | "muted" | "no_phone";

/** Why nobody would get this message about a report of this kelompok, or null when someone would. `userId` is the Wakil KI it would be passed to. */
export async function whyNotTold(db: Db, viewer: Viewer, kelompokId: number, name: "submitted" | "returned" | "reopened" | "passed_on", userId?: number): Promise<NotTold | null> {
  await getKelompok(db, viewer, { id: kelompokId });
  const chosen = await getSettings(db);
  if (!chosen.whatsappSending || !hasAppUrl()) return "sending_off";
  if (!chosen[switchKey(name)]) return "muted";
  return (await recipients(db, userId ? { userId } : { kelompokId, roles: name === "submitted" ? ["ki"] : ["penerobos"] })).length ? null : "no_phone";
}

/** Whether the KI would get the review link by WhatsApp if the report were sent now. */
export async function reviewLinkWorks(db: Db, whatsapp: WhatsApp, viewer: Viewer, kelompokId: number): Promise<boolean> {
  await getKelompok(db, viewer, { id: kelompokId });
  return (await whyNotTold(db, viewer, kelompokId, "submitted")) === null && isConnected(whatsapp);
}

/** When the KI got the link to this version of the report, or whether it may still go out within seconds. */
export async function reviewLinkSent(
  db: Db,
  viewer: Viewer,
  report: { id: number | null; kelompok: { id: number; desaId: number } },
  now = new Date(),
): Promise<{ sentAt: Date | null; soon: boolean }> {
  assertCanViewKelompok(viewer, report.kelompok);
  if (report.id === null) return { sentAt: null, soon: false };
  const [latest] = await db
    .select({ id: reportEvents.id })
    .from(reportEvents)
    .where(eq(reportEvents.reportId, report.id))
    .orderBy(desc(reportEvents.id))
    .limit(1);
  if (!latest) return { sentAt: null, soon: false };
  const rows = await db.select().from(messageOutbox).where(like(messageOutbox.key, `submitted:event-${latest.id}:%`));
  const { whatsappSending } = await getSettings(db);
  return {
    sentAt: rows.find((r) => r.status === "sent")?.sentAt ?? null,
    soon: whatsappSending && rows.some((r) => (r.status === "pending" && r.sendAfter <= now) || (r.status === "unknown" && r.lastError === null)),
  };
}
