import { createHmac, timingSafeEqual } from "node:crypto";

/** Made from WAHA's own key, so there is no second secret to keep. */
const keyFor = (purpose: string, apiKey: string) => createHmac("sha256", apiKey).update(purpose).digest("hex");

/** What WAHA signs incoming messages with. */
export const hookKey = (apiKey: string) => keyFor("incoming-messages", apiKey);

/**
 * Tells senders and messages apart without saying who they are. With a key, because there are few enough phone numbers to try
 * them all against a plain hash.
 */
export function anonymous(value: string) {
  const apiKey = process.env.WAHA_API_KEY;
  if (!apiKey) throw new Error("WAHA_API_KEY is not set");
  return createHmac("sha256", keyFor("bot-questions", apiKey)).update(value).digest("hex");
}

/** Whether `body`, exactly as it arrived, was signed by our own WAHA. */
export function isSigned(body: string, signature: string | null, apiKey: string) {
  const given = Buffer.from(signature ?? "", "hex");
  const right = createHmac("sha512", hookKey(apiKey)).update(body).digest();
  return given.length === right.length && timingSafeEqual(given, right);
}
