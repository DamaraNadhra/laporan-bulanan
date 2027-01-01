import type { WhatsApp } from "./types";
import { WahaClient } from "./waha";

/** Used when no WhatsApp server is set up. Messages then wait and expire, and the admin page says why. */
const notConfigured: WhatsApp = {
  connection: async () => ({ state: "not_configured", phone: null }),
  connect: async () => {},
  disconnect: async () => {},
  qr: async () => null,
  sendText: async () => {
    throw new Error("WAHA_URL is not set");
  },
  sendFile: async () => {
    throw new Error("WAHA_URL is not set");
  },
  listen: async () => {},
  groups: async () => [],
  refreshGroups: async () => {},
  numberOf: async () => null,
  reply: async () => {
    throw new Error("WAHA_URL is not set");
  },
  seen: async () => {},
  typing: async () => {},
};

export function getWhatsApp(): WhatsApp {
  const url = process.env.WAHA_URL;
  const apiKey = process.env.WAHA_API_KEY;
  if (!url || !apiKey) return notConfigured;
  return new WahaClient({ url, apiKey, session: process.env.WAHA_SESSION || undefined, hookUrl: process.env.WAHA_HOOK_URL || undefined });
}
