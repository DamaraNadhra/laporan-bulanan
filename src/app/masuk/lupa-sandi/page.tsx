import type { Metadata } from "next";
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
import styles from "../masuk.module.css";
import { LoginShell } from "../shell";
import { AskForm } from "./ask-form";
import { CodeForm } from "./code-form";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "Lupa kata sandi" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/masuk/lupa-sandi">) {
  const returnTo = safePath((await searchParams)[RETURN_PARAM]);
  if (await getViewer()) redirect(returnTo ?? routes.home);
  const backToLogin = withReturn(routes.login, returnTo);
  const now = new Date();
  const cookie = await readResetCookie();
  const at = await getResetStep(getDb(), cookie?.token, now);

  if (at?.step === "password") {
    return (
      <LoginShell step="password" title="Kodenya benar. Buat kata sandi baru">
        <NewPasswordForm accounts={at.accounts} minLength={MIN_PASSWORD_LENGTH} returnTo={returnTo} />
      </LoginShell>
    );
  }
  if (at && cookie) {
    return (
      <LoginShell step="code" title="Buka WhatsApp, lalu tulis kodenya di sini">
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
      <LoginShell step="unavailable" title="Minta admin membuatkan kata sandi baru">
        <div className={styles.form}>
          <p>Biasanya kata sandi baru bisa dibuat dengan kode lewat WhatsApp. Sekarang WhatsApp aplikasi ini sedang tidak mengirim pesan.</p>
          <ButtonLink href={backToLogin} data-nav="back">
            Kembali ke halaman masuk
          </ButtonLink>
        </div>
      </LoginShell>
    );
  }
  return (
    <LoginShell step="ask" title="Buat kata sandi baru dengan kode WhatsApp">
      <AskForm backToLogin={backToLogin} />
    </LoginShell>
  );
}
