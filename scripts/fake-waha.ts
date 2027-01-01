import { createHmac, randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

/** How the fake answers when asked to send. `lost` takes the message and then hangs up; `slow` takes it and never answers. */
export type FakeMode = "ok" | "refuse" | "error" | "lost" | "slow";

export interface FakeMessage {
  chatId: string;
  text: string;
  /** Only when a file came along. */
  file?: { name: string; type: string; bytes: Buffer };
}

/** What someone writes to the linked number. */
export interface FakeQuestion {
  text: string;
  /** Their number, digits only. */
  from: string;
  /** As most people look in WhatsApp now: under a hidden id. `unknown` leaves out the number behind it too. */
  hidden?: boolean | "unknown";
  /** The id of a group, with whether it tags the linked number there or answers one of its messages. */
  group?: string;
  tag?: boolean;
  answers?: boolean;
  id?: string;
  at?: Date;
}

interface FakeConfig {
  ignore?: { groups?: boolean };
  gows?: { storage?: { messages?: boolean } };
  webhooks?: { url: string; events: string[]; hmac?: { key: string } }[];
}

export interface FakeWaha {
  url: string;
  apiKey: string;
  /** Everything that would have reached WhatsApp. */
  sent: FakeMessage[];
  status: string | null;
  mode: FakeMode;
  /** Numbers without WhatsApp. */
  unknownNumbers: Set<string>;
  /** Gives an error, with the id in it, when asked for the number behind a hidden id. */
  failLookups: boolean;
  /** As the app asked for it, when it made or changed the session. */
  config: FakeConfig | null;
  /** How often the session started again for a change of settings. */
  restarts: number;
  groups: { id: string; name: string }[];
  /** Blue ticks and "typing", in order: `seen 614...@c.us`. */
  signs: string[];
  /** Brings a message to the app, signed, as WAHA would. What the app answered, or null when WAHA would not bring it. */
  ask(question: FakeQuestion): Promise<number | null>;
  close(): Promise<void>;
}

const API_KEY = "fake-key";
const LINKED = { id: "61491570006@c.us", lid: "100000000000001@lid", pushName: "Contoh" };

/** A made-up hidden id for a number. */
const hiddenId = (phone: string) => `2${phone.padStart(14, "0")}@lid`;

/** WAHA's `message` event with the GOWS engine, with the parts the app reads. */
export function messageEvent({ text, from, hidden, group, tag, answers, id = randomUUID(), at = new Date() }: FakeQuestion) {
  const sender = hidden ? hiddenId(from) : `${from}@c.us`;
  const info = { ...(hidden && hidden !== "unknown" && { SenderAlt: `${from}@s.whatsapp.net` }) };
  const contextInfo = tag ? { contextInfo: { mentionedJID: [hidden ? LINKED.lid : LINKED.id.replace("@c.us", "@s.whatsapp.net")] } } : {};
  const body = tag ? `@${(hidden ? LINKED.lid : LINKED.id).split("@")[0]} ${text}` : text;
  return {
    id: `evt_${id}`,
    timestamp: at.getTime(),
    event: "message",
    session: "default",
    me: LINKED,
    payload: {
      id: `false_${group ?? sender}_${id}${group ? `_${sender}` : ""}`,
      timestamp: Math.floor(at.getTime() / 1000),
      from: group ?? sender,
      fromMe: false,
      participant: group ? sender : null,
      body,
      hasMedia: false,
      replyTo: answers ? { id: "3EB0", participant: LINKED.lid, body: "..." } : null,
      _data: { Info: info, Message: { extendedTextMessage: { text: body, ...contextInfo } } },
    },
  };
}

/**
 * Behaves like the parts of WAHA this app uses, and sends nothing anywhere. For tests and `pnpm dev:local`.
 * `POST /fake {"status": "WORKING"}` pretends someone scanned the code; `GET /fake` shows what was sent, and
 * `GET /fake/file/1` the file of the first message. `POST /fake/ask {"from": "61491570156", "text": "..."}` writes to the
 * linked number, with `group` and `tag` for a group.
 */
export async function startFakeWaha({ port = 0, host = "127.0.0.1", status = null as string | null } = {}): Promise<FakeWaha> {
  const ask = async (question: FakeQuestion) => {
    const hook = fake.config?.webhooks?.[0];
    if (!hook || fake.status !== "WORKING" || (question.group && fake.config?.ignore?.groups)) return null;
    const body = JSON.stringify(messageEvent(question));
    const signature = createHmac("sha512", hook.hmac?.key ?? "").update(body).digest("hex");
    const res = await fetch(hook.url, { method: "POST", headers: { "content-type": "application/json", "x-webhook-hmac": signature, "x-webhook-hmac-algorithm": "sha512" }, body });
    return res.status;
  };
  const groups = [
    { id: "120363000000000001@g.us", name: "Pengurus Sydney 1" },
    { id: "120363000000000002@g.us", name: "Uji bot" },
  ];
  const fake: Omit<FakeWaha, "url" | "close"> = { apiKey: API_KEY, sent: [], status, mode: "ok", unknownNumbers: new Set(), failLookups: false, config: null, restarts: 0, groups, signs: [], ask };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const json = (code: number, value: unknown) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(value));
    const route = `${req.method} ${url.pathname}`;

    if (route === "GET /fake") {
      const sent = fake.sent.map(({ file, ...m }, i) => ({ ...m, ...(file && { file: { name: file.name, type: file.type, size: file.bytes.length, see: `/fake/file/${i + 1}` } }) }));
      return json(200, { status: fake.status, mode: fake.mode, config: fake.config, signs: fake.signs, sent });
    }
    if (route === "POST /fake/ask") return json(200, { app: await fake.ask(body) });
    if (route.startsWith("GET /fake/file/")) {
      const file = fake.sent[Number(url.pathname.split("/")[3]) - 1]?.file;
      return file ? res.writeHead(200, { "content-type": file.type }).end(file.bytes) : json(404, { message: "No file" });
    }
    if (route === "POST /fake") {
      Object.assign(fake, body);
      return json(200, { status: fake.status, mode: fake.mode });
    }
    if (req.headers["x-api-key"] !== API_KEY) return json(401, { message: "Unauthorized", statusCode: 401 });

    const info = () => ({ name: "default", status: fake.status, config: fake.config ?? {}, me: fake.status === "WORKING" ? LINKED : null });
    if (route === "POST /api/sessions") {
      fake.config = body.config;
      fake.status = "SCAN_QR_CODE";
      return json(201, info());
    }
    if (url.pathname.startsWith("/api/sessions/default")) {
      if (fake.status === null) return json(404, { message: "Session not found", statusCode: 404 });
      const action = url.pathname.split("/")[4];
      if (req.method === "PUT") {
        fake.config = body.config;
        fake.restarts++;
      }
      if (action === "start" || action === "restart") fake.status = "SCAN_QR_CODE";
      if (action === "logout") fake.status = "STOPPED";
      return json(action ? 201 : 200, info());
    }
    if (route === "GET /api/default/auth/qr") {
      if (fake.status !== "SCAN_QR_CODE") return json(422, { error: "Can get QR code only in SCAN_QR_CODE status" });
      return res.writeHead(200, { "content-type": "image/png" }).end(await fakeQr());
    }
    if (route === "GET /api/contacts/check-exists") {
      const phone = url.searchParams.get("phone") ?? "";
      const exists = !fake.unknownNumbers.has(phone);
      return json(200, exists ? { numberExists: true, chatId: `${phone}@c.us` } : { numberExists: false });
    }
    if (route === "GET /api/default/groups") return json(200, fake.groups.map((g) => ({ JID: g.id, Name: g.name })));
    if (route === "POST /api/default/groups/refresh") return json(201, { success: true });
    if (route.startsWith("GET /api/default/lids/")) {
      const lid = decodeURIComponent(url.pathname.split("/")[4] ?? "");
      if (fake.failLookups) return json(500, { message: `Could not find ${lid}` });
      const number = lid.replace("@lid", "").slice(1).replace(/^0+/, "");
      return json(200, { lid, pn: fake.unknownNumbers.has(number) ? null : `${number}@c.us` });
    }
    const sign = { "POST /api/sendSeen": "seen", "POST /api/startTyping": "typing", "POST /api/stopTyping": "stopped" }[route];
    if (sign) {
      fake.signs.push(`${sign} ${body.chatId}`);
      return json(201, {});
    }
    if (route === "POST /api/sendText" || route === "POST /api/sendFile") {
      if (fake.status !== "WORKING") return json(422, { error: "Session status is not as expected. Try again later or restart the session" });
      // With the message in it, as a server may do. What must not be in our log must not get there this way either.
      if (fake.mode === "refuse") return json(400, { message: "Bad request", text: body.text });
      if (fake.mode === "error") return json(500, { message: "Internal server error", text: body.text });
      const { file } = body;
      if (route.endsWith("/sendFile") && !(file?.data && file.filename && file.mimetype)) return json(422, { error: "Only a file inside the request is supported here" });
      fake.sent.push({
        chatId: body.chatId,
        text: body.text ?? body.caption,
        ...(file && { file: { name: file.filename, type: file.mimetype, bytes: Buffer.from(file.data, "base64") } }),
      });
      if (fake.mode === "lost") return res.destroy();
      if (fake.mode === "slow") return;
      return json(201, { id: `true_${body.chatId}_${randomUUID()}`, fromMe: true });
    }
    return json(404, { message: "Not found" });
  });

  await new Promise<void>((resolve) => server.listen(port, host, resolve));
  return Object.assign(fake, {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  });
}

/** Looks a little like a QR code and says that it is not one. */
async function fakeQr() {
  // Only here, so the rest also runs where nothing is installed.
  const { default: sharp } = await import("sharp");
  const dots = Array.from({ length: 625 }, (_, i) => [i % 25, Math.floor(i / 25)] as const)
    .filter(([x, y]) => (x * 7 + y * 13 + x * y) % 3 === 0)
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="-2 -2 29 29"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/>${dots}<rect x="4" y="9.5" width="17" height="6" fill="#fff"/><text x="12.5" y="13.7" font-size="4" font-family="sans-serif" text-anchor="middle">CONTOH</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
