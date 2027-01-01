import { z } from "zod";

/** A message someone wrote, with only what the bot needs of it. */
export interface Incoming {
  /** WhatsApp's id for it. */
  id: string;
  /** Where to answer: a group, or the person. */
  chatId: string;
  inGroup: boolean;
  /** `1234@lid`, a hidden id, or `61400000000@c.us`. */
  sender: string;
  /** The number behind a hidden id, when WhatsApp sent it along. Digits only. */
  senderNumber: string | null;
  /** Without the tags in it. Empty for a voice message or a photo. */
  text: string;
  /** In a group: it tags the bot or answers one of its messages. Always true in a private chat. */
  forBot: boolean;
  at: Date;
}

const context = z.object({ contextInfo: z.object({ mentionedJID: z.array(z.string()).nullish() }).nullish() });

/** The parts we use of WAHA's `message` event with the GOWS engine, version 2026.11.1. */
const event = z.object({
  event: z.literal("message"),
  me: z.object({ id: z.string(), lid: z.string().nullish() }),
  payload: z.object({
    id: z.string().min(1).max(300),
    timestamp: z.number(),
    from: z.string(),
    fromMe: z.boolean(),
    participant: z.string().nullish(),
    body: z.string().nullish(),
    hasMedia: z.boolean().nullish(),
    replyTo: z.object({ participant: z.string().nullish() }).nullish(),
    _data: z
      .object({
        Info: z.object({ SenderAlt: z.string().nullish() }).nullish(),
        Message: z.record(z.string(), z.unknown()).nullish(),
      })
      .nullish(),
  }),
});

/** `1234:12@lid` is the same person on their second device. */
const plain = (id: string) => id.replace(/:\d+(?=@)/, "").replace(/@s\.whatsapp\.net$/, "@c.us");
const digits = (id: string) => /^\d+/.exec(id)?.[0] ?? "";
const numberIn = (id: string | null | undefined) => (id ? (/^(\d+)@c\.us$/.exec(plain(id))?.[1] ?? null) : null);

/** Null for everything the bot has nothing to do with: our own messages, statuses, channels, and notices of WhatsApp itself. */
export function readIncoming(raw: unknown): Incoming | null {
  const parsed = event.safeParse(raw);
  if (!parsed.success) return null;
  const { me, payload: p } = parsed.data;
  const chatId = plain(p.from);
  const inGroup = chatId.endsWith("@g.us");
  if (p.fromMe || (!inGroup && !/^\d+@(lid|c\.us)$/.test(chatId))) return null;
  const sender = inGroup ? p.participant && plain(p.participant) : chatId;
  // A sticker says thanks or hello, and asks nothing.
  if (!sender || (!p.body && !p.hasMedia) || p._data?.Message?.stickerMessage) return null;

  const body = p.body ?? "";
  const mine = [me.id, me.lid].flatMap((id) => (id ? [plain(id)] : []));
  const mentioned = Object.values(p._data?.Message ?? {}).flatMap((part) => context.safeParse(part).data?.contextInfo?.mentionedJID ?? []);
  // Tagging everyone names the bot too, but then its own number is not in the text.
  const tagged = mentioned.some((id) => mine.includes(plain(id))) && mine.some((id) => body.includes(`@${digits(id)}`));
  const answersUs = Boolean(p.replyTo?.participant && mine.includes(plain(p.replyTo.participant)));
  return {
    id: p.id,
    chatId,
    inGroup,
    sender,
    senderNumber: numberIn(sender) ?? numberIn(p._data?.Info?.SenderAlt),
    text: body.replace(/@\d{6,}/g, " ").replace(/\s+/g, " ").trim(),
    forBot: !inGroup || tagged || answersUs,
    at: new Date(p.timestamp * 1000),
  };
}
