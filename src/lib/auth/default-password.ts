import { randomInt } from "node:crypto";
import { fillPattern, type PatternValues } from "./password-pattern";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** Twelve easy-to-read characters, such as `k7mp-w3xh-9tqd`. */
export function randomPassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

/**
 * The first password of a new account, from the `defaultPasswordPattern` setting. The fields it may use are in
 * password-pattern.ts. Falls back to a random password when there is no pattern or a value it needs is missing.
 */
export function defaultPassword(pattern: string | null, values: PatternValues) {
  if (!pattern) return randomPassword();
  const { text, missing } = fillPattern(pattern, values);
  return missing.length ? randomPassword() : text;
}
