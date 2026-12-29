import { both, type Text } from "@/lib/language";

/** The thing does not exist, or this person may not know that it does. Pages answer with 404. */
export class NotFoundError extends Error {
  name = "NotFoundError";
  constructor(readonly text: Text = both("Tidak ditemukan.", "Not found.")) {
    super(text.id);
  }
}

/** This person may see it but not do this. */
export class ForbiddenError extends Error {
  name = "ForbiddenError";
  constructor(readonly text: Text = both("Akun ini tidak boleh melakukan itu.", "This account may not do that.")) {
    super(text.id);
  }
}

/** Allowed for this person, but not now. `text` can be shown as it is. */
export class RuleError extends Error {
  name = "RuleError";
  constructor(
    readonly code: string,
    readonly text: Text,
  ) {
    super(text.id);
  }
}

/**
 * For the `catch` of a server action: what to show, in both languages so it changes with the page, or throws again when it is not one of ours.
 * Zod errors become a general message, because the form already stops wrong input.
 */
export function messageFor(error: unknown): Text {
  if (error instanceof RuleError || error instanceof ForbiddenError || error instanceof NotFoundError) return error.text;
  if (error instanceof Error && error.name === "ZodError") return both("Ada isian yang belum benar. Cek lagi, lalu simpan.", "Something is not filled in correctly. Check it, then save.");
  throw error;
}
