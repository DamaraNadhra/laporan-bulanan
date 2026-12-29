import { useT } from "#use-t";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { LanguageButton } from "@/components/ui/language-button";
import styles from "./message-page.module.css";

export default function NotFound() {
  const t = useT();
  return (
    <main data-enter="" className={styles.page}>
      <LanguageButton className={styles.language} />
      <h1>{t("Halaman tidak ditemukan", "Page not found")}</h1>
      <p>{t("Alamatnya salah, atau akun Anda tidak punya akses ke sana.", "The address is wrong, or your account has no access to it.")}</p>
      <ButtonLink href={routes.home} tone="ondark">
        {t("Ke beranda", "To home")}
      </ButtonLink>
    </main>
  );
}
