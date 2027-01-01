import { createHmac, timingSafeEqual } from "node:crypto";

/** What WAHA signs incoming messages with. Made from its own key, so there is no second secret to keep. */
export const hookKey = (apiKey: string) => createHmac("sha256", apiKey).update("incoming-messages").digest("hex");

/** Whether `body`, exactly as it arrived, was signed by our own WAHA. */
export function isSigned(body: string, signature: string | null, apiKey: string) {
  const given = Buffer.from(signature ?? "", "hex");
  const right = createHmac("sha512", hookKey(apiKey)).update(body).digest();
  return given.length === right.length && timingSafeEqual(given, right);
}
