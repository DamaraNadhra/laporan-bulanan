import { NotSentError, type Connection, type ConnectionState, type OutgoingFile, type WhatsApp } from "./types";

export interface WahaOptions {
  url: string;
  apiKey: string;
  session?: string;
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

  async connect() {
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
      const config = { ignore: { status: true, groups: true, channels: true, broadcast: true } };
      await this.request("POST", "/api/sessions", { body: { name: this.session, start: true, config } });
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

  private async send(path: string, message: Record<string, unknown>) {
    let res: Response;
    try {
      res = await this.request("POST", path, {
        body: { session: this.session, ...message },
        timeoutMs: this.options.sendTimeoutMs ?? 60_000,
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

  private async request(
    method: "GET" | "POST",
    path: string,
    { body, accept = "application/json", timeoutMs = QUICK_MS }: { body?: unknown; accept?: string; timeoutMs?: number } = {},
  ) {
    const res = await fetch(`${this.options.url.replace(/\/$/, "")}${path}`, {
      method,
      headers: { accept, "x-api-key": this.options.apiKey, ...(body !== undefined && { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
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
