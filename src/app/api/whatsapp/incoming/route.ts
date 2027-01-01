import { after } from "next/server";
import { answerMessage, withoutNames } from "@/lib/bot/answer";
import { readIncoming } from "@/lib/bot/incoming";
import { understand } from "@/lib/bot/understand";
import { getDb } from "@/lib/db/client";
import { printPageFor } from "@/lib/pdf";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { isSigned } from "@/lib/whatsapp/hook";

/** More than any message. A small picture of an attachment can come along. */
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Where our own WAHA brings messages while the bot is on. Nobody signs in here: only what WAHA signed counts, and Caddy keeps
 * the address off the internet (docker-compose.prod.yml). It says yes at once, because WAHA would otherwise bring it again.
 */
export async function POST(request: Request) {
  const apiKey = process.env.WAHA_API_KEY;
  if (!apiKey || Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return new Response(null, { status: 404 });
  const body = await request.text();
  if (!isSigned(body, request.headers.get("x-webhook-hmac"), apiKey)) return new Response(null, { status: 401 });
  const message = readIncoming(JSON.parse(body));
  if (message?.forBot) {
    after(() => answerMessage(getDb(), message, { whatsapp: getWhatsApp(), understand, print: printPageFor }).catch((error) => console.error("Bot:", withoutNames(error))));
  }
  return Response.json({ ok: true });
}
