import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import styles from "./message-page.module.css";

export default function NotFound() {
  return (
    <main data-enter="" className={styles.page}>
      <h1>Halaman tidak ditemukan</h1>
      <p>Alamatnya salah, atau akun Anda tidak punya akses ke sana.</p>
      <ButtonLink href={routes.home} tone="ondark">
        Ke beranda
      </ButtonLink>
    </main>
  );
}
