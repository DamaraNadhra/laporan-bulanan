"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import { startTransition, useOptimistic } from "react";
import { chooseLanguageAction } from "@/app/language/actions";
import type { Lang } from "@/lib/language";
import { heading } from "./direction";
import { Flag } from "./flag";
import styles from "./language-button.module.css";

/**
 * Shows the present language, and one tap changes to the other. The button answers at once. The page follows as a whole
 * when the server has it, so it is never half in one language, and keeps what is open and typed on it.
 */
export function LanguageButton({ className }: { className?: string }) {
  const t = useT();
  const [lang, setLang] = useOptimistic<Lang>(t.lang);
  const other: Lang = lang === "id" ? "en" : "id";
  const change = () =>
    startTransition(async () => {
      setLang(other);
      heading("none");
      // Without a connection the button goes back to what the page still is.
      await chooseLanguageAction(other).catch(() => {});
    });
  return (
    <button type="button" className={clsx(styles.button, className)} onClick={change}>
      <Flag lang={lang} className={styles.flag} />
      <span aria-hidden>{lang.toUpperCase()}</span>
      <span className={styles.spoken}>
        {lang === "id" ? "ID, bahasa Indonesia. " : "EN, English. "}
        {/* In the language it leads to, for whoever cannot read this one. */}
        <span lang={other}>{other === "en" ? "Switch to English" : "Ganti ke bahasa Indonesia"}</span>
      </span>
    </button>
  );
}
