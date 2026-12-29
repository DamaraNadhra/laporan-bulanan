"use client";

import { useT } from "#use-t";
import { Button } from "@/components/ui/button";
import { LanguageButton } from "@/components/ui/language-button";
import styles from "./message-page.module.css";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main data-enter="" className={styles.page}>
      <LanguageButton className={styles.language} />
      <h1>{t("Halaman gagal dibuka", "The page could not be opened")}</h1>
      <p>{t("Coba lagi. Kalau masih gagal, tunggu beberapa menit atau hubungi admin.", "Try again. If it still fails, wait a few minutes or contact admin.")}</p>
      <Button tone="ondark" onClick={reset}>
        {t("Coba lagi", "Try again")}
      </Button>
    </main>
  );
}
