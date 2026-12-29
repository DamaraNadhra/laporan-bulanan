"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/current";
import { setLanguage } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { isLang, type Lang } from "@/lib/language";
import { rememberLang } from "@/lib/language/server";

/** Also for someone who is not signed in: then only this browser remembers it. The answer brings the whole page in the new language. */
export async function chooseLanguageAction(lang: Lang) {
  if (!isLang(lang)) return;
  const viewer = await getViewer();
  if (viewer) await setLanguage(getDb(), viewer, lang);
  await rememberLang(lang);
  revalidatePath("/", "layout");
}
