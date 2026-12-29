"use client";

import { useActionState, useEffect, useState } from "react";
import { heading } from "@/components/ui/direction";
import { TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import styles from "../masuk.module.css";
import { askAgainAction, checkCodeAction, startOverAction, type ResetState } from "./actions";
import { inWords } from "./wait";

const START: ResetState = { error: null, answers: 0 };

const CLOSED = {
  over: { title: "Kodenya sudah tidak berlaku", text: "Minta kode baru di bawah." },
  used_up: { title: "Sudah 5 kali salah", text: "Kode ini tidak berlaku lagi. Minta kode baru di bawah." },
};

/** Six digits from whatever was typed or pasted, also from the whole message. */
const readCode = (text: string) => (/(?<!\d)\d{6}(?!\d)/.exec(text)?.[0] ?? text.replace(/\D/g, "")).slice(0, 6);

/** One field, not six: a phone can fill it in by itself, and pasting and correcting work as everywhere. */
function CodeField() {
  const [code, setCode] = useState("");
  return (
    <TextField
      label="Kode 6 angka"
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
            Kalau user ID <strong className={styles.typed}>{typed}</strong> terdaftar dan punya nomor HP, kodenya dikirim ke WhatsApp nomor itu.
          </>
        ) : (
          "Kalau nomor yang Anda tulis terdaftar, kodenya dikirim ke WhatsApp nomor itu."
        )}{" "}
        Kodenya berlaku {minutes} menit.
      </p>
      <form action={check} onSubmit={() => heading("forward")} className={styles.form}>
        {open && <RequiredNote />}
        {open && <CodeField key={checked.answers} />}
        {wrong && (
          <Warning title={wrong.title} tone="danger">
            {wrong.text}
          </Warning>
        )}
        {open && <SubmitButton pendingLabel="Sedang memeriksa">Lanjut</SubmitButton>}
      </form>

      <section className={styles.nothing}>
        <h2 className={styles.question}>Kodenya tidak masuk?</h2>
        <p>
          Tunggu sebentar, lalu minta kode baru. Kalau tetap tidak masuk, minta admin membuatkan kata sandi baru. Akun tanpa nomor HP, akun yang
          diblokir, dan akun admin tidak mendapat kode.
        </p>
        {asked.error && (
          <Warning title={asked.error.title} tone="danger">
            {asked.error.text}
          </Warning>
        )}
        <form action={askAgain} onSubmit={() => heading("stay")}>
          <SubmitButton tone={open ? "outline" : "primary"} pendingLabel="Sedang meminta kode" {...(left > 0 && { disabled: true })}>
            {left > 0 ? `Minta kode baru ${inWords(left)} lagi` : "Minta kode baru"}
          </SubmitButton>
        </form>
        <form action={startOverAction} onSubmit={() => heading("back")}>
          <SubmitButton tone="quiet" pendingLabel="Sebentar">
            Pakai user ID atau nomor lain
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
