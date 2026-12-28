import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { getViewer } from "@/lib/auth/current";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { LoginForm } from "./login-form";
import styles from "./masuk.module.css";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/masuk">) {
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  return (
    <main className={styles.page}>
      <div data-enter="" className={styles.intro}>
        <Logo />
        <h1 className={styles.title}>Masuk untuk isi atau lihat laporan</h1>
      </div>
      <div className={styles.panel}>
        <LoginForm returnTo={returnTo} />
      </div>
    </main>
  );
}
