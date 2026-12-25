/** The thing does not exist, or this person may not know that it does. Pages answer with 404. */
export class NotFoundError extends Error {
  name = "NotFoundError";
}

/** This person may see it but not do this. */
export class ForbiddenError extends Error {
  name = "ForbiddenError";
}

/** Allowed for this person, but not now. `message` is Indonesian and can be shown as is. */
export class RuleError extends Error {
  name = "RuleError";
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * For the `catch` of a server action: the message to show, or throws again when it is not one of ours.
 * Zod errors become a general message, because the form already stops wrong input.
 */
export function messageFor(error: unknown): string {
  if (error instanceof RuleError || error instanceof ForbiddenError || error instanceof NotFoundError) return error.message;
  if (error instanceof Error && error.name === "ZodError") return "Ada isian yang belum benar. Cek lagi, lalu simpan.";
  throw error;
}
