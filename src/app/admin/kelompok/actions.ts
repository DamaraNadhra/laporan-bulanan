"use server";

import { redirect } from "next/navigation";
import { createKelompok, deleteKelompok, moveKelompok, updateKelompok } from "@/lib/data/kelompok";
import type { FormState } from "@/lib/form-state";
import { NOT_SENT } from "@/lib/form-state";
import { routes } from "@/lib/routes";
import { change } from "../access";

const input = (form: FormData) => ({ name: String(form.get("name") ?? ""), timezone: String(form.get("timezone") ?? ""), desaId: Number(form.get("desa")) || null });

export async function createKelompokAction(state: FormState, form: FormData): Promise<FormState> {
  let slug = "";
  const next = await change(state, async (db, viewer) => {
    slug = (await createKelompok(db, viewer, input(form))).slug;
  });
  if (next.error) return next;
  redirect(routes.admin.oneKelompok(slug));
}

export async function updateKelompokAction(id: number, slug: string, state: FormState, form: FormData): Promise<FormState> {
  let now = slug;
  const next = await change(state, async (db, viewer) => {
    now = (await updateKelompok(db, viewer, id, input(form))).slug;
  });
  // The address follows the name while nothing uses the kelompok yet.
  if (!next.error && now !== slug) redirect(routes.admin.oneKelompok(now));
  return next;
}

export async function moveKelompokAction(id: number, by: -1 | 1) {
  await change(NOT_SENT, (db, viewer) => moveKelompok(db, viewer, id, by));
}

export async function deleteKelompokAction(id: number, state: FormState): Promise<FormState> {
  const next = await change(state, (db, viewer) => deleteKelompok(db, viewer, id));
  if (next.error) return next;
  redirect(routes.admin.kelompok);
}
