"use server";

import { redirect } from "next/navigation";
import { createDesa, deleteDesa, updateDesa } from "@/lib/data/desa-list";
import type { FormState } from "@/lib/form-state";
import { routes } from "@/lib/routes";
import { change } from "../access";

const nameIn = (form: FormData) => String(form.get("name") ?? "");

export async function createDesaAction(state: FormState, form: FormData): Promise<FormState> {
  let slug = "";
  const next = await change(state, async (db, viewer) => {
    slug = (await createDesa(db, viewer, nameIn(form))).slug;
  });
  if (next.error) return next;
  redirect(routes.admin.oneDesa(slug));
}

export async function updateDesaAction(id: number, slug: string, state: FormState, form: FormData): Promise<FormState> {
  let now = slug;
  const next = await change(state, async (db, viewer) => {
    now = (await updateDesa(db, viewer, id, nameIn(form))).slug;
  });
  // The address follows the name while nothing uses the desa yet.
  if (!next.error && now !== slug) redirect(routes.admin.oneDesa(now));
  return next;
}

export async function deleteDesaAction(id: number, state: FormState): Promise<FormState> {
  const next = await change(state, (db, viewer) => deleteDesa(db, viewer, id));
  if (next.error) return next;
  redirect(routes.admin.kelompok);
}
