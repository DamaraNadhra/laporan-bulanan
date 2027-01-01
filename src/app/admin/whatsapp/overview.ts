import "server-only";
import { cache } from "react";
import { getAccount } from "@/lib/data/account";
import { getNoticeSettings } from "@/lib/data/notices";
import { getDb } from "@/lib/db/client";
import { getSettings } from "@/lib/settings";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { countMessages } from "@/lib/whatsapp/log";
import { requireAdmin } from "../access";

/** What the lines at the left and every part of the page need, asked for once. */
export const getOverview = cache(async () => {
  const viewer = await requireAdmin();
  const db = getDb();
  const [connection, settings, notices, counts, account] = await Promise.all([getWhatsApp().connection(), getSettings(db), getNoticeSettings(db, viewer), countMessages(db, viewer), getAccount(db, viewer)]);
  return { viewer, connection, settings, notices, counts, account };
});
