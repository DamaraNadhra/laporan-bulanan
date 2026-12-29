import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/current";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { LoginForm } from "./login-form";
import { LoginShell } from "./shell";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/masuk">) {
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  return (
    <LoginShell title="Masuk untuk isi atau lihat laporan">
      <LoginForm returnTo={returnTo} />
    </LoginShell>
  );
}
