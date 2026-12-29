import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/current";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { LoginForm } from "./login-form";
import { LoginShell } from "./shell";

export const generateMetadata = titled(both("Masuk", "Log in"));

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const t = await getT();
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  return (
    <LoginShell title={t("Masuk untuk isi atau lihat laporan", "Log in to fill in or read the report")}>
      <LoginForm returnTo={returnTo} />
    </LoginShell>
  );
}
