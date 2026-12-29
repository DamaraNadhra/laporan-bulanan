"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LANG, translate, type Lang, type Translate } from ".";

const Language = createContext<Lang>(DEFAULT_LANG);

/** Around the whole app. When the language changes, everything on the page is drawn again where it stands. */
export function LanguageProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <Language value={lang}>{children}</Language>;
}

/** `t` in a component. Import it from `#use-t`, so it works in server and client components alike. */
export const useT = (): Translate => translate(useContext(Language));
