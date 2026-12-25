import "server-only";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import type { Db } from "@/lib/db/types";
import { messageFor, NotFoundError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { canManageAccounts, type Viewer } from "@/lib/permissions";

/** Start every admin page and action with this. For anyone else these pages do not exist. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!canManageAccounts(viewer)) notFound();
  return viewer;
}

/** Runs one admin change and turns what went wrong into text for the form. */
export async function change(before: FormState, work: (db: Db, viewer: Viewer) => Promise<unknown>): Promise<FormState> {
  const viewer = await requireAdmin();
  try {
    await work(getDb(), viewer);
  } catch (error) {
    return { error: messageFor(error), saved: before.saved };
  }
  revalidatePath("/", "layout");
  return { error: null, saved: before.saved + 1 };
}

/** For a page that names something in its address: a 404 when it is not there. */
export async function orNotFound<T>(loading: Promise<T>): Promise<T> {
  try {
    return await loading;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
