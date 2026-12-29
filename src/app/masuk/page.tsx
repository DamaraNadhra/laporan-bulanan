import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { redirect } from "next/navigation";
import { LanguageButton } from "@/components/ui/language-button";
import { Logo } from "@/components/ui/logo";
import { getViewer } from "@/lib/auth/current";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { LoginForm } from "./login-form";
import styles from "./masuk.module.css";

export const generateMetadata = titled(both("Masuk", "Log in"));

export default async function LoginPage({ searchParams }: PageProps<"/masuk">) {
  const t = await getT();
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  return (
    <main className={styles.page}>
      <LanguageButton className={styles.language} />
      <div data-enter="" className={styles.intro}>
        <Logo />
        <h1 className={styles.title}>{t("Masuk untuk isi atau lihat laporan", "Log in to fill in or read the report")}</h1>
      </div>
      <div className={styles.panel}>
        <LoginForm returnTo={returnTo} />
      </div>
    </main>
  );
}
