import type { Text } from "@/lib/language";

/** What a form's server action answers. `saved` counts, so saving twice in a row still says so. */
export interface FormState {
  error: Text | null;
  saved: number;
}

export const NOT_SENT: FormState = { error: null, saved: 0 };
