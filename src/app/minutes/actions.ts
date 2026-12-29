"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/current";
import { deleteNotulen } from "@/lib/data/notulen";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";

export async function deleteNotulenAction(id: number, state: FormState): Promise<FormState> {
  const viewer = await requireViewer();
  try {
    await deleteNotulen(getDb(), viewer, id);
  } catch (error) {
    return { ...state, error: messageFor(error) };
  }
  revalidatePath("/", "layout");
  return { error: null, saved: state.saved + 1 };
}
