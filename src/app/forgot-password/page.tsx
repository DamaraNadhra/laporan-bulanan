import { both } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/account";
import { getViewer, readResetCookie } from "@/lib/auth/current";
import { getResetStep, RESET_LIMITS } from "@/lib/auth/reset";
import { getDb } from "@/lib/db/client";
import { looksLikePhone } from "@/lib/phone";
import { RETURN_PARAM, routes, safePath, withReturn } from "@/lib/routes";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { canSendNow } from "@/lib/whatsapp/review-link";
import styles from "../login/login.module.css";
import { LoginShell } from "../login/shell";
import { AskForm } from "./ask-form";
import { CodeForm } from "./code-form";
import { NewPasswordForm } from "./new-password-form";

export const generateMetadata = titled(both("Lupa kata sandi", "Forgot your password"));

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const t = await getT();
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  const backToLogin = withReturn(routes.login, returnTo);
  const now = new Date();
  const cookie = await readResetCookie();
  const at = await getResetStep(getDb(), cookie?.token, now, t);

  if (at?.step === "password") {
    return (
      <LoginShell step="password" title={t("Kodenya benar. Buat kata sandi baru", "The code is right. Make a new password")}>
        <NewPasswordForm accounts={at.accounts} minLength={MIN_PASSWORD_LENGTH} returnTo={returnTo} />
      </LoginShell>
    );
  }
  if (at && cookie) {
    return (
      <LoginShell step="code" title={t("Buka WhatsApp, lalu tulis kodenya di sini", "Open WhatsApp, then type the code here")}>
        <CodeForm
          // A new code starts over: an empty field, five tries, and the countdown.
          key={at.askedAt.getTime()}
          // The number itself is never repeated on screen, also not the one that was typed.
          typed={looksLikePhone(cookie.login) ? null : cookie.login}
          state={at.state}
          minutes={RESET_LIMITS.minutes}
          waitSeconds={at.askAgainAt ? Math.ceil((at.askAgainAt.getTime() - now.getTime()) / 1000) : 0}
        />
      </LoginShell>
    );
  }
  if (!(await canSendNow(getDb(), getWhatsApp()))) {
    return (
      <LoginShell step="unavailable" title={t("Minta admin membuatkan kata sandi baru", "Ask admin to make a new password for you")}>
        <div className={styles.form}>
          <p>{t("Biasanya kata sandi baru bisa dibuat dengan kode lewat WhatsApp. Sekarang WhatsApp aplikasi ini sedang tidak mengirim pesan.", "Usually you can make a new password with a code by WhatsApp. Right now the WhatsApp of this app is not sending messages.")}</p>
          <ButtonLink href={backToLogin} data-nav="back">
            {t("Kembali ke halaman masuk", "Back to the login page")}
          </ButtonLink>
        </div>
      </LoginShell>
    );
  }
  return (
    <LoginShell step="ask" title={t("Buat kata sandi baru dengan kode WhatsApp", "Make a new password with a WhatsApp code")}>
      <AskForm backToLogin={backToLogin} />
    </LoginShell>
  );
}
