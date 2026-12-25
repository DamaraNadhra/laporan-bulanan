import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/account";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Ganti kata sandi" };

export default async function PasswordPage({ searchParams }: PageProps<"/ganti-sandi">) {
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  const viewer = await requireViewer({ allowPasswordPrompt: true });
  const asked = viewer.mustChangePassword;
  const canSkip = asked && viewer.level !== "admin";
  return (
    <AppShell
      left={asked ? "Laporan Bulanan" : "Beranda"}
      back={asked ? undefined : routes.home}
      account={await getAccount(getDb(), viewer)}
      title={canSkip ? "Mau ganti kata sandi dulu?" : "Ganti kata sandi"}
      lead={
        canSkip
          ? "Kata sandi sekarang dibuatkan admin. Bisa juga diganti nanti lewat menu akun."
          : asked
            ? "Akun admin harus memakai kata sandi sendiri sebelum lanjut."
            : "Setelah diganti, perangkat lain yang memakai akun ini akan keluar."
      }
    >
      <PasswordForm canSkip={canSkip} minLength={MIN_PASSWORD_LENGTH} returnTo={returnTo} />
    </AppShell>
  );
}
