"use server";

import { redirect } from "next/navigation";
import { createFaq, deleteFaq, hideFaq, moveFaq, updateFaq } from "@/lib/data/faq";
import type { FormState } from "@/lib/form-state";
import { NOT_SENT } from "@/lib/form-state";
import { routes } from "@/lib/routes";
import { change } from "../access";

const input = (form: FormData) => {
  const field = (name: string) => String(form.get(name) ?? "");
  return { question: field("question"), answer: field("answer"), questionEn: field("questionEn"), answerEn: field("answerEn") };
};

export async function createFaqAction(state: FormState, form: FormData): Promise<FormState> {
  const next = await change(state, (db, viewer) => createFaq(db, viewer, input(form)));
  if (next.error) return next;
  redirect(routes.admin.faq);
}

export async function updateFaqAction(id: number, state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => updateFaq(db, viewer, id, input(form)));
}

export async function hideFaqAction(id: number, hidden: boolean, state: FormState): Promise<FormState> {
  return change(state, (db, viewer) => hideFaq(db, viewer, id, hidden));
}

export async function moveFaqAction(id: number, by: -1 | 1) {
  await change(NOT_SENT, (db, viewer) => moveFaq(db, viewer, id, by));
}

export async function deleteFaqAction(id: number, state: FormState): Promise<FormState> {
  const next = await change(state, (db, viewer) => deleteFaq(db, viewer, id));
  if (next.error) return next;
  redirect(routes.admin.faq);
}
