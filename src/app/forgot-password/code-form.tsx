"use client";

import { useT } from "#use-t";
import { useActionState, useEffect, useState } from "react";
import { heading } from "@/components/ui/direction";
import { TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import styles from "../login/login.module.css";
import { askAgainAction, checkCodeAction, startOverAction, type ResetState } from "./actions";
import { both } from "@/lib/language";
import { inWords } from "./wait";

const START: ResetState = { error: null, answers: 0 };

const CLOSED = {
  over: { title: both("Kodenya sudah tidak berlaku", "The code is no longer valid"), text: both("Minta kode baru di bawah.", "Ask for a new code below.") },
  used_up: { title: both("Sudah 5 kali salah", "Wrong 5 times"), text: both("Kode ini tidak berlaku lagi. Minta kode baru di bawah.", "This code is no longer valid. Ask for a new code below.") },
};

/** Six digits from whatever was typed or pasted, also from the whole message. */
const readCode = (text: string) => (/(?<!\d)\d{6}(?!\d)/.exec(text)?.[0] ?? text.replace(/\D/g, "")).slice(0, 6);

/** One field, not six: a phone can fill it in by itself, and pasting and correcting work as everywhere. */
function CodeField() {
  const t = useT();
  const [code, setCode] = useState("");
  return (
    <TextField
      label={t("Kode 6 angka", "6-digit code")}
      name="code"
      className={styles.code}
      value={code}
      onChange={(e) => setCode(readCode(e.target.value))}
      inputMode="numeric"
      autoComplete="one-time-code"
      enterKeyHint="go"
      autoFocus
      required
    />
  );
}

/** Seconds until zero. By the clock, because a phone stops counting while WhatsApp is open. */
function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const update = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [seconds]);
  return left;
}

/** `typed` is the user ID someone typed, null for a phone number. Nothing here may depend on whether it exists. */
export function CodeForm({ typed, state, minutes, waitSeconds }: { typed: string | null; state: "open" | "over" | "used_up"; minutes: number; waitSeconds: number }) {
  const t = useT();
  const [checked, check] = useActionState(checkCodeAction, START);
  const [asked, askAgain] = useActionState(askAgainAction, START);
  const left = useCountdown(waitSeconds);
  const closed = checked.closed ?? (state === "open" ? null : state);
  const open = !closed;
  const wrong = closed ? CLOSED[closed] : checked.error;
  return (
    <div className={styles.form}>
      <p>
        {typed ? (
          <>
            {t("Kalau user ID", "If the user ID")} <strong className={styles.typed}>{typed}</strong> {t("terdaftar dan punya nomor HP, kodenya dikirim ke WhatsApp nomor itu.", "is registered and has a phone number, the code is sent to that number by WhatsApp.")}
          </>
        ) : (
          t("Kalau nomor yang Anda tulis terdaftar, kodenya dikirim ke WhatsApp nomor itu.", "If the number you wrote is registered, the code is sent to it by WhatsApp.")
        )}{" "}
        {t(`Kodenya berlaku ${minutes} menit.`, `The code is valid for ${minutes} minutes.`)}
      </p>
      <form action={check} onSubmit={() => heading("forward")} className={styles.form}>
        {open && <RequiredNote />}
        {open && <CodeField key={checked.answers} />}
        {wrong && (
          <Warning title={t(wrong.title)} tone="danger">
            {t(wrong.text)}
          </Warning>
        )}
        {open && <SubmitButton pendingLabel={t("Sedang memeriksa", "Checking")}>{t("Lanjut", "Continue")}</SubmitButton>}
      </form>

      <section className={styles.nothing}>
        <h2 className={styles.question}>{t("Kodenya tidak masuk?", "No code yet?")}</h2>
        <p>
          {t("Tunggu sebentar, lalu minta kode baru. Kalau tetap tidak masuk, minta admin membuatkan kata sandi baru. Akun tanpa nomor HP, akun yang diblokir, dan akun admin tidak mendapat kode.", "Wait a moment, then ask for a new code. If it still does not arrive, ask admin to make a new password for you. Accounts without a phone number, blocked accounts and admin accounts get no code.")}
        </p>
        {asked.error && (
          <Warning title={t(asked.error.title)} tone="danger">
            {t(asked.error.text)}
          </Warning>
        )}
        <form action={askAgain} onSubmit={() => heading("stay")}>
          <SubmitButton tone={open ? "outline" : "primary"} pendingLabel={t("Sedang meminta kode", "Asking for a code")} {...(left > 0 && { disabled: true })}>
            {left > 0 ? t(`Minta kode baru ${inWords(left)} lagi`, `Ask for a new code in ${inWords(left, t)}`) : t("Minta kode baru", "Ask for a new code")}
          </SubmitButton>
        </form>
        <form action={startOverAction} onSubmit={() => heading("back")}>
          <SubmitButton tone="quiet" pendingLabel={t("Sebentar", "One moment")}>
            {t("Pakai user ID atau nomor lain", "Use another user ID or number")}
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
