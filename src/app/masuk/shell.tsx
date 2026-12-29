import type { ReactNode } from "react";
import { LanguageButton } from "@/components/ui/language-button";
import { Logo } from "@/components/ui/logo";
import styles from "./masuk.module.css";

/** The pages for someone who is not signed in. `step` changes when the same page goes on to something else. */
export function LoginShell({ title, step = "", children }: { title: string; step?: string; children: ReactNode }) {
  return (
    <main className={styles.page}>
      <LanguageButton className={styles.language} />
      <div data-enter="" className={styles.intro}>
        <Logo />
        <div aria-live="polite">
          <h1 key={step} data-enter={step ? "" : undefined} className={styles.title}>
            {title}
          </h1>
        </div>
      </div>
      <div className={styles.panel}>
        <div key={step} data-enter={step ? "" : undefined}>
          {children}
        </div>
      </div>
    </main>
  );
}
