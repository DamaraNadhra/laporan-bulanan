export type ConnectionState =
  /** No WhatsApp server is set up for this app. */
  | "not_configured"
  /** The WhatsApp server does not answer. */
  | "unreachable"
  /** No number is linked, or the session is switched off. */
  | "stopped"
  | "starting"
  /** Waiting for someone to scan the QR code. */
  | "scan"
  /** WhatsApp wants a passkey, which only its own dashboard can handle. */
  | "passkey"
  | "working"
  | "failed";

export interface Connection {
  state: ConnectionState;
  /** The linked number, digits only. */
  phone: string | null;
}

export interface OutgoingFile {
  /** As people see it in the chat, such as `laporan-sydney-1-2026-12.pdf`. */
  name: string;
  /** `application/pdf` */
  type: string;
  bytes: Uint8Array;
}

export interface Group {
  id: string;
  name: string;
}

/** What the app needs from WhatsApp. WAHA today; Meta's Cloud API could take its place. */
export interface WhatsApp {
  /** Never throws: a server that does not answer is a state too. */
  connection(): Promise<Connection>;
  /** Starts linking a number, or starts a stopped session again. `listening` is whether the bot is on. */
  connect(listening?: boolean): Promise<void>;
  /** Unlinks the number. */
  disconnect(): Promise<void>;
  /** The current QR code as PNG. Null when there is nothing to scan. */
  qr(): Promise<Uint8Array | null>;
  /**
   * Sends to a number with country code, digits only. Throws NotSentError when it certainly did not leave;
   * any other error means nobody knows.
   */
  sendText(phone: string, text: string): Promise<{ id: string | null }>;
  /**
   * The same with a file above the text. `file` is called once the number is known to be on WhatsApp and right before
   * sending, so it can still refuse with a NotSentError.
   */
  sendFile(phone: string, text: string, file: () => Promise<OutgoingFile>): Promise<{ id: string | null }>;

  /**
   * Starts or stops handing incoming messages to the app, for lib/bot. The number stays linked, but reconnects, which takes
   * some seconds. Does nothing when it is already so, or while no number was ever linked.
   */
  listen(on: boolean): Promise<void>;
  /** The groups the linked number is in. */
  groups(): Promise<Group[]>;
  /** Asks WhatsApp itself for the groups. Not often: it refuses after a while. */
  refreshGroups(): Promise<void>;
  /** The number behind a hidden id such as `1234@lid`, digits only. Null when WhatsApp does not tell. */
  numberOf(lid: string): Promise<string | null>;
  /** Answers in a chat that wrote first, by WhatsApp's id of it. `file` goes above the text. Throws like `sendText`. */
  reply(chatId: string, text: string, file?: OutgoingFile): Promise<void>;
  /** The blue ticks. */
  seen(chatId: string, message: { id: string; sender: string | null }): Promise<void>;
  /** "sedang mengetik" */
  typing(chatId: string, on: boolean): Promise<void>;
}

/** `no_pdf`: the file could not be made. `obsolete`: it may not go out any more. `locked`: it waits until the system is unlocked. */
export type NotSentReason = "no_whatsapp" | "refused" | "unreachable" | "no_pdf" | "obsolete" | "locked";

/** The message certainly did not leave, so sending it again cannot make it arrive twice. */
export class NotSentError extends Error {
  name = "NotSentError";
  constructor(
    readonly reason: NotSentReason,
    message: string,
  ) {
    super(message);
  }
}
