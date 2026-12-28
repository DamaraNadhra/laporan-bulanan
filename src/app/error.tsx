"use client";

import { Button } from "@/components/ui/button";
import styles from "./message-page.module.css";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main data-enter="" className={styles.page}>
      <h1>Halaman gagal dibuka</h1>
      <p>Coba lagi. Kalau masih gagal, tunggu beberapa menit atau hubungi admin.</p>
      <Button tone="ondark" onClick={reset}>
        Coba lagi
      </Button>
    </main>
  );
}
