import "server-only";
import { cookies, headers } from "next/headers";
import { cache, use } from "react";
import { getViewer } from "@/lib/auth/current";
import { DEFAULT_LANG, isLang, translate, type Lang, type Text, type Translate } from ".";

/** The language of this browser, for pages without an account. */
export const LANGUAGE_COOKIE = "laporan_bahasa";

/** Our own Chromium sends this when it makes a PDF. The report is in Indonesian for everyone, and so is the name of its file. */
export const PRINT_HEADER = "x-laporan-cetak";

/** What the person chose on any device, else what this browser shows. */
export const getLang = cache(async (): Promise<Lang> => {
  if ((await headers()).has(PRINT_HEADER)) return DEFAULT_LANG;
  const chosen = (await getViewer())?.language ?? (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return isLang(chosen) ? chosen : DEFAULT_LANG;
});

/** `t` for pages, and everything else on the server that waits. */
export const getT = cache(async (): Promise<Translate> => translate(await getLang()));

/** `t` for a server component that does not wait. Import it from `#use-t`. */
export const useT = (): Translate => use(getT());

export async function rememberLang(lang: Lang) {
  (await cookies()).set(LANGUAGE_COOKIE, lang, { sameSite: "lax", path: "/", maxAge: 400 * 86_400 });
}

/** The name of a page: `export const generateMetadata = titled(both("Masuk", "Log in"))`. */
export const titled = (title: Text) => async () => ({ title: (await getT())(title) });
