"use server";

import type { SendResult } from "@/lib/whatsapp/send-own";
import { both, type Text } from "@/lib/language";
import { requireViewer } from "@/lib/auth/current";
import { addForDesa, changeAddition, removeAddition, type AdditionInput } from "@/lib/data/desa-additions";
import { getDb } from "@/lib/db/client";
import { messageFor, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { z } from "zod";
import { routes } from "@/lib/routes";
import { parseMonthKey } from "@/lib/time";
import { sendOwn } from "@/lib/whatsapp/send-own";
import { askForDesa } from "@/lib/whatsapp/own";

const id = z.number().int();

/** Runs a change of what the desa added, and says what went wrong. */
async function change(work: (viewer: Viewer) => Promise<unknown>): Promise<{ error: Text | null }> {
  const viewer = await requireViewer();
  try {
    await work(viewer);
    return { error: null };
  } catch (error) {
    return { error: messageFor(error) };
  }
}

/** Adds a point to a kelompok's approved report, for the desa's own pages. */
export async function addPointAction(key: string, kelompokId: number, values: AdditionInput) {
  return change(async (viewer) => {
    const month = parseMonthKey(key);
    if (!month) throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
    await addForDesa(getDb(), viewer, { kelompokId: id.parse(kelompokId), month }, values);
  });
}

export async function changePointAction(point: number, values: AdditionInput) {
  return change((viewer) => changeAddition(getDb(), viewer, id.parse(point), values));
}

export async function removePointAction(point: number) {
  return change((viewer) => removeAddition(getDb(), viewer, id.parse(point)));
}

/** Sends the desa report's PDF to the number of whoever is signed in. `desa` is the slug admin chose. */
export async function sendDesaAction(key: string, desa?: string): Promise<SendResult> {
  const viewer = await requireViewer({ returnTo: routes.desaReport(key, desa) });
  return sendOwn(viewer, async () => {
    const month = parseMonthKey(key);
    if (!month) throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
    return askForDesa(getDb(), viewer, month, new Date(), desa);
  });
}
