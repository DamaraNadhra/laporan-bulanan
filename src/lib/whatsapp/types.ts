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

/** What the app needs from WhatsApp. WAHA today; Meta's Cloud API could take its place. */
export interface WhatsApp {
  /** Never throws: a server that does not answer is a state too. */
  connection(): Promise<Connection>;
  /** Starts linking a number, or starts a stopped session again. */
  connect(): Promise<void>;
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
