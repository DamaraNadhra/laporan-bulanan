import { z } from "zod";
import { hookKey } from "./hook";
import { NotSentError, type Connection, type ConnectionState, type Group, type OutgoingFile, type WhatsApp } from "./types";

export interface WahaOptions {
  url: string;
  apiKey: string;
  session?: string;
  /** Where WAHA brings incoming messages, as WAHA itself reaches the app. Without it there is no bot. */
  hookUrl?: string;
  /** For sending. WAHA answers only after WhatsApp has taken the message. */
  sendTimeoutMs?: number;
}

const STATES: Record<string, ConnectionState> = {
  STOPPED: "stopped",
  STARTING: "starting",
  SCAN_QR_CODE: "scan",
  PASSKEY_REQUIRED: "passkey",
  PASSKEY_CONFIRMATION_REQUIRED: "passkey",
  WORKING: "working",
  FAILED: "failed",
};

/** Failures before the request reached WAHA. */
const NOT_CONNECTED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);

const QUICK_MS = 5_000;
/** A change of settings stops the session and starts it again before WAHA answers. */
const RESTART_MS = 45_000;

/** As GOWS gives them, with the people in it left out. */
const groupList = z.array(z.object({ JID: z.string(), Name: z.string().nullish() }));

class WahaError extends Error {
  name = "WahaError";
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Talks to our own WAHA server (https://waha.devlike.pro), engine GOWS, one session. */
export class WahaClient implements WhatsApp {
  private readonly session: string;

  constructor(private readonly options: WahaOptions) {
    this.session = options.session ?? "default";
  }

  async connection(): Promise<Connection> {
    try {
      const res = await this.request("GET", this.sessionPath());
      const info = (await res.json()) as { status?: string; me?: { id?: string } | null };
      const state = STATES[info.status ?? ""] ?? "failed";
      return { state, phone: state === "working" ? (/^\d+/.exec(info.me?.id ?? "")?.[0] ?? null) : null };
    } catch (error) {
      return { state: error instanceof WahaError && error.status === 404 ? "stopped" : "unreachable", phone: null };
    }
  }

  async connect(listening = false) {
    const { state } = await this.connection();
    if (state === "working" || state === "starting" || state === "scan" || state === "passkey") return;
    if (state === "failed") {
      await this.request("POST", this.sessionPath("/restart"));
      return;
    }
    try {
      await this.request("POST", this.sessionPath("/start"));
    } catch (error) {
      if (!(error instanceof WahaError && error.status === 404)) throw error;
      await this.request("POST", "/api/sessions", { body: { name: this.session, start: true, config: this.config(listening) } });
    }
  }

  async disconnect() {
    await this.request("POST", this.sessionPath("/logout"));
  }

  async qr() {
    try {
      const res = await this.request("GET", `/api/${encodeURIComponent(this.session)}/auth/qr?format=image`, { accept: "image/png" });
      return new Uint8Array(await res.arrayBuffer());
    } catch (error) {
      if (error instanceof WahaError && error.status >= 400 && error.status < 500) return null;
      throw error;
    }
  }

  async sendText(phone: string, text: string) {
    return this.send("/api/sendText", { chatId: await this.findChat(phone), text, linkPreview: false });
  }

  /** The file travels inside the request, so it never needs an address of its own. WAHA takes up to 50 MB. */
  async sendFile(phone: string, text: string, file: () => Promise<OutgoingFile>) {
    const chatId = await this.findChat(phone);
    const { name, type, bytes } = await file();
    const data = Buffer.from(bytes).toString("base64");
    return this.send("/api/sendFile", { chatId, caption: text, file: { mimetype: type, filename: name, data } });
  }

  async listen(on: boolean) {
    const config = this.config(on);
    let now: { config?: { ignore?: { groups?: boolean }; webhooks?: { url?: string; hmac?: { key?: string } | null }[] | null } };
    try {
      now = await (await this.request("GET", this.sessionPath())).json();
    } catch (error) {
      if (error instanceof WahaError && error.status === 404) return;
      throw error;
    }
    const [hook] = now.config?.webhooks ?? [];
    const [wanted] = config.webhooks ?? [];
    if (hook?.url === wanted?.url && hook?.hmac?.key === wanted?.hmac.key && now.config?.ignore?.groups === config.ignore.groups) return;
    await this.request("PUT", this.sessionPath(), { body: { name: this.session, config }, timeoutMs: RESTART_MS });
  }

  /** With the bot off WAHA leaves groups alone. With it on, it passes messages to us and keeps none of them itself. */
  private config(listening: boolean) {
    const ignore = { status: true, groups: !listening, channels: true, broadcast: true };
    if (!listening) return { ignore };
    const { hookUrl, apiKey } = this.options;
    if (!hookUrl) throw new Error("WAHA_HOOK_URL is not set");
    // Two minutes of trying again cover a deploy. The app answers each message once, and nothing that is older.
    const retries = { policy: "constant", delaySeconds: 5, attempts: 24 };
    return { ignore, gows: { storage: { messages: false } }, webhooks: [{ url: hookUrl, events: ["message"], hmac: { key: hookKey(apiKey) }, retries }] };
  }

  async groups(): Promise<Group[]> {
    const res = await this.request("GET", this.chatPath("/groups?exclude=participants&sortBy=subject&sortOrder=asc"));
    return groupList.parse(await res.json()).map((g) => ({ id: g.JID, name: g.Name || g.JID }));
  }

  async refreshGroups() {
    await this.request("POST", this.chatPath("/groups/refresh"), { timeoutMs: 20_000 });
  }

  async numberOf(lid: string) {
    const res = await this.request("GET", this.chatPath(`/lids/${encodeURIComponent(lid)}`), { called: "hidden-id" });
    const { pn } = (await res.json()) as { pn?: string | null };
    return /^(\d+)@c\.us$/.exec(pn ?? "")?.[1] ?? null;
  }

  async reply(chatId: string, text: string, file?: OutgoingFile) {
    if (!file) return void (await this.send("/api/sendText", { chatId, text, linkPreview: false }, "answer"));
    const data = Buffer.from(file.bytes).toString("base64");
    await this.send("/api/sendFile", { chatId, caption: text, file: { mimetype: file.type, filename: file.name, data } }, "answer-with-file");
  }

  async seen(chatId: string, { id, sender }: { id: string; sender: string | null }) {
    await this.request("POST", "/api/sendSeen", { body: { session: this.session, chatId, messageIds: [id], ...(sender && { participant: sender }) } });
  }

  async typing(chatId: string, on: boolean) {
    await this.request("POST", on ? "/api/startTyping" : "/api/stopTyping", { body: { session: this.session, chatId } });
  }

  private async send(path: string, message: Record<string, unknown>, called?: string) {
    let res: Response;
    try {
      res = await this.request("POST", path, {
        body: { session: this.session, ...message },
        timeoutMs: this.options.sendTimeoutMs ?? 60_000,
        called,
      });
    } catch (error) {
      throw certainlyNotSent(error) ?? error;
    }
    const sent = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
    return { id: (typeof sent?.id === "string" ? sent.id : sent?.id?._serialized) ?? null };
  }

  /** WAHA accepts a message to a number without WhatsApp and never says it went nowhere, so ask first. */
  private async findChat(phone: string) {
    let found: { numberExists?: boolean; chatId?: string };
    try {
      const query = new URLSearchParams({ phone, session: this.session });
      found = await (await this.request("GET", `/api/contacts/check-exists?${query}`, { timeoutMs: 20_000 })).json();
    } catch (error) {
      throw certainlyNotSent(error) ?? new NotSentError("unreachable", String(error));
    }
    if (found.numberExists === false) throw new NotSentError("no_whatsapp", "The number is not on WhatsApp");
    return found.chatId ?? `${phone}@c.us`;
  }

  private sessionPath(action = "") {
    return `/api/sessions/${encodeURIComponent(this.session)}${action}`;
  }

  private chatPath(path: string) {
    return `/api/${encodeURIComponent(this.session)}${path}`;
  }

  private async request(
    method: "GET" | "POST" | "PUT",
    path: string,
    // `called` stands in an error for the address and what WAHA said, when those would tell who it is about.
    { body, accept = "application/json", timeoutMs = QUICK_MS, called }: { body?: unknown; accept?: string; timeoutMs?: number; called?: string } = {},
  ) {
    const res = await fetch(`${this.options.url.replace(/\/$/, "")}${path}`, {
      method,
      headers: { accept, "x-api-key": this.options.apiKey, ...(body !== undefined && { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok && called) throw new WahaError(res.status, `WAHA ${called} answered ${res.status}`);
    if (!res.ok) throw new WahaError(res.status, `WAHA ${method} ${path.split("?")[0]} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res;
  }
}

/** Only a refusal or a connection that was never made. A timeout or a 5xx may come after WhatsApp took the message. */
function certainlyNotSent(error: unknown): NotSentError | null {
  if (error instanceof WahaError && error.status >= 400 && error.status < 500 && error.status !== 408) {
    return new NotSentError("refused", error.message);
  }
  const code = error instanceof Error ? (error.cause as { code?: string } | undefined)?.code : undefined;
  return code && NOT_CONNECTED.has(code) ? new NotSentError("unreachable", `WAHA: ${code}`) : null;
}
