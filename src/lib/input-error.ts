import type { ZodError } from "zod";
import { RuleError } from "@/lib/errors";
import { both, type Text } from "@/lib/language";

/** Zod keeps one string for each rule, so the rules are given `text.id` and this finds the whole text again. */
export function inputError(error: ZodError, texts: Record<string, Text>) {
  const found = Object.values(texts).find((text) => text.id === error.issues[0]?.message);
  return new RuleError("input", found ?? both("Ada isian yang belum benar.", "Something is not filled in correctly."));
}
