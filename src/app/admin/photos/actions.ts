"use server";

import type { Text } from "@/lib/language";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/current";
import { reviewPhoto } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";

export async function reviewPhotoAction(id: number, accept: boolean): Promise<Text | null> {
  const viewer = await requireViewer();
  try {
    await reviewPhoto(getDb(), viewer, id, accept);
  } catch (error) {
    return messageFor(error);
  }
  revalidatePath("/", "layout");
  return null;
}
