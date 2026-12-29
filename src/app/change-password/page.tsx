import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { AppShell } from "@/components/ui/app-shell";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/account";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { PasswordForm } from "./password-form";

export const generateMetadata = titled(both("Ganti kata sandi", "Change password"));

export default async function PasswordPage({ searchParams }: PageProps<"/change-password">) {
  const t = await getT();
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  const viewer = await requireViewer({ allowPasswordPrompt: true });
  const asked = viewer.mustChangePassword;
  const canSkip = asked && viewer.level !== "admin";
  return (
    <AppShell
      left={asked ? "Laporan Bulanan" : t("Beranda", "Home")}
      back={asked ? undefined : routes.home}
      account={await getAccount(getDb(), viewer)}
      title={canSkip ? t("Mau ganti kata sandi dulu?", "Change your password first?") : t("Ganti kata sandi", "Change password")}
      lead={
        canSkip
          ? t("Kata sandi sekarang dibuatkan admin. Bisa juga diganti nanti lewat menu akun.", "Admin made your current password. You can also change it later in the account menu.")
          : asked
            ? t("Akun admin harus memakai kata sandi sendiri sebelum lanjut.", "An admin account needs its own password before you go on.")
            : t("Setelah diganti, perangkat lain yang memakai akun ini akan keluar.", "After the change, other devices using this account are logged out.")
      }
    >
      <PasswordForm canSkip={canSkip} minLength={MIN_PASSWORD_LENGTH} returnTo={returnTo} />
    </AppShell>
  );
}
