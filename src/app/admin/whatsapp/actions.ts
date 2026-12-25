"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { assertAllowed, canManageWhatsApp } from "@/lib/permissions";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { MESSAGE_STATE, NOTE_TEXT } from "@/lib/whatsapp/labels";
import { messageState, queueTest, sendAgain } from "@/lib/whatsapp/log";

const PAGE = "/admin/whatsapp";

async function admin() {
  const viewer = await requireViewer();
  assertAllowed(canManageWhatsApp(viewer));
  return viewer;
}

export interface TestState {
  phone: string;
  error: string | null;
  result: { ok: boolean; title: string; text: string } | null;
}

export async function testAction(_: TestState, form: FormData): Promise<TestState> {
  const phone = String(form.get("phone") ?? "");
  try {
    const viewer = await admin();
    const key = await queueTest(getDb(), viewer, { phone, requestId: String(form.get("requestId") ?? "") });
    // Other messages may be waiting too, each with a pause. Do not keep admin waiting for all of them.
    await Promise.race([dispatch(getDb(), getWhatsApp()), new Promise((done) => setTimeout(done, 15_000))]);
    const sent = await messageState(getDb(), viewer, key);
    revalidatePath(PAGE);
    if (!sent) return { phone, error: "Coba lagi.", result: null };
    const text = {
      sent: "Cek HP tujuan. Kalau tidak masuk dalam semenit, lihat catatan pesan di bawah.",
      logged: "Pengiriman sedang mati, jadi pesan ini hanya dicatat dan tidak dikirim.",
      waiting: "WhatsApp belum tersambung. Pesan ini dikirim begitu tersambung, paling lama dalam sehari.",
    }[sent.state as string];
    return {
      phone,
      error: null,
      result: { ok: sent.state === "sent", title: MESSAGE_STATE[sent.state].label, text: text ?? (sent.note ? NOTE_TEXT[sent.note] : "") },
    };
  } catch (error) {
    return { phone, error: messageFor(error), result: null };
  }
}

export async function sendAgainAction(id: number): Promise<string | null> {
  try {
    await sendAgain(getDb(), await admin(), id);
    // The scheduler sends it within seconds.
    revalidatePath(PAGE);
    return null;
  } catch (error) {
    return messageFor(error);
  }
}

/** Starts linking, or tries again after it stopped. */
export async function connectAction(): Promise<string | null> {
  await admin();
  try {
    await getWhatsApp().connect();
  } catch (error) {
    console.error("WhatsApp could not be started:", error);
    return "Server WhatsApp tidak menjawab. Tunggu sebentar, lalu coba lagi.";
  }
  revalidatePath(PAGE);
  return null;
}

export async function disconnectAction(): Promise<string | null> {
  await admin();
  try {
    await getWhatsApp().disconnect();
  } catch (error) {
    console.error("WhatsApp could not be disconnected:", error);
    return "Belum bisa diputus. Coba lagi, atau hapus perangkat tertaut dari HP.";
  }
  revalidatePath(PAGE);
  return null;
}
