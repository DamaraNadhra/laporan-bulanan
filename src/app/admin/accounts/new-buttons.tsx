import { useT } from "#use-t";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";

/** Desktop only: the ways to add accounts, in the head of the page. */
export function NewAccountButtons() {
  const t = useT();
  return (
    <>
      <ButtonLink href={routes.admin.manyAccounts} tone="outline" icon="users-round">
        {t("Daftarkan banyak sekaligus", "Add several at once")}
      </ButtonLink>
      <ButtonLink href={routes.admin.newAccount} icon="user-plus">
        {t("Daftarkan akun", "Add an account")}
      </ButtonLink>
    </>
  );
}
