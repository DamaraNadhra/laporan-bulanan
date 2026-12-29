"use server";

import { both } from "@/lib/language";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { reopenReport } from "@/lib/data/admin-home";
import { closeMonth, reopenMonth, setDeadline, setDefaultDeadline, setFirstMonth } from "@/lib/data/periods";
import { RuleError } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import { fromInputs, parseMonthKey, SYDNEY } from "@/lib/time";
import { sendSoon } from "@/lib/whatsapp/scheduler";
import { change } from "../access";

const monthOf = (key: string) => parseMonthKey(key) ?? notFound();
const text = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function setDeadlineAction(key: string, state: FormState, form: FormData): Promise<FormState> {
  const month = monthOf(key);
  return change(state, async (db, viewer) => {
    const deadline = fromInputs(text(form, "date"), text(form, "time"), SYDNEY);
    if (!deadline) throw new RuleError("date", both("Isi tanggal dan jamnya.", "Fill in the date and time."));
    await setDeadline(db, viewer, month, deadline);
  });
}

export async function closeMonthAction(key: string, state: FormState): Promise<FormState> {
  const month = monthOf(key);
  return change(state, (db, viewer) => closeMonth(db, viewer, month));
}

export async function reopenMonthAction(key: string, state: FormState, form: FormData): Promise<FormState> {
  const month = monthOf(key);
  return change(state, (db, viewer) => reopenMonth(db, viewer, month, fromInputs(text(form, "until"), "23:59", SYDNEY)));
}

export async function setFirstMonthAction(state: FormState, form: FormData): Promise<FormState> {
  return change(state, async (db, viewer) => {
    const month = parseMonthKey(`${text(form, "year")}-${text(form, "month").padStart(2, "0")}`);
    if (!month) throw new RuleError("month", both("Pilih bulan dan tahunnya.", "Choose the month and year."));
    await setFirstMonth(db, viewer, month);
  });
}

export async function setDefaultDeadlineAction(state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) =>
    setDefaultDeadline(db, viewer, { deadlineDay: Number(text(form, "day")), deadlineTime: text(form, "time").slice(0, 5) }),
  );
}

export async function reopenReportAction(kelompokId: number, key: string, state: FormState, form: FormData): Promise<FormState> {
  const month = monthOf(key);
  // Without the switch on the page there was nothing to choose.
  const notify = !form.has("asked") || form.has("notify");
  const done = await change(state, (db, viewer) => reopenReport(db, viewer, { kelompokId, month }, text(form, "reason"), new Date(), notify));
  // Reopening has queued the message to the penerobos.
  if (!done.error) after(sendSoon);
  return done;
}
