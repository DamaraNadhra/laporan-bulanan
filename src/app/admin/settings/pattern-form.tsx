"use client";

import { useT } from "#use-t";
import { onlyIndonesian } from "@/lib/language";
import { useId, useRef, useState } from "react";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { fillPattern, unknownFields } from "@/lib/auth/password-pattern";
import { setPatternAction } from "./actions";

const EXAMPLE = { peran: "penerobos", kelompok: "Sydney 1", nama: onlyIndonesian("Contoh Nama"), ki: onlyIndonesian("Contoh Imam") };
/** What `randomPassword` makes looks like this. */
const RANDOM = onlyIndonesian("k7mp-w3xh-9tqd");
/** With and without capitals. */
const PARTS = ["{Nama KI}", "{nama ki}", "{Nama}", "{nama}", "{Kelompok}", "{kelompok}", "{Peran}", "{peran}"];
const [CAPITALS, SMALL] = PARTS as [string, string];

export function PatternForm({ pattern: saved }: { pattern: string }) {
  const t = useT();
  const [pattern, setPattern] = useState(saved);
  const input = useRef<HTMLInputElement>(null);
  const inserts = useId();
  const unknown = unknownFields(pattern);

  function insert(part: string) {
    const at = input.current?.selectionStart ?? pattern.length;
    const end = input.current?.selectionEnd ?? at;
    setPattern(`${pattern.slice(0, at)}${part}${pattern.slice(end)}`);
    input.current?.focus();
  }

  return (
    <>
      <p className={styles.intro}>
        {saved
          ? t("Akun baru dan kata sandi yang diatur ulang memakai pola ini. Kosongkan kalau mau acak.", "New accounts and reset passwords use this pattern. Leave it empty to make them random.")
          : t("Belum ada pola, jadi akun baru dan kata sandi yang diatur ulang dapat kata sandi acak.", "There is no pattern yet, so new accounts and reset passwords get a random one.")}{" "}
        {t("Kata sandi yang sudah ada tidak berubah.", "Passwords that exist already stay the same.")}
      </p>
      <ActionForm action={setPatternAction} submit={t("Simpan pola", "Save pattern")}>
        <TextField
          ref={input}
          label={t("Pola", "Pattern")}
          hint={t("Tulis kata atau angka apa saja.", "Write any words or numbers.")}
          optional
          name="pattern"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          maxLength={100}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={unknown.length ? t(`Bagian ${unknown.join(", ")} tidak dikenal.`, `${unknown.join(", ")} is not a known part.`) : null}
        />
        <div role="group" aria-labelledby={inserts} className={styles.inserts}>
          <p id={inserts}>{t("Tekan untuk menyisipkan isi yang berbeda di tiap akun:", "Press to insert what differs for each account:")}</p>
          <div className={styles.chips}>
            {PARTS.map((p) => (
              <button key={p} type="button" className={styles.chip} onClick={() => insert(p)} aria-label={t(`Sisipkan ${p}, ${p === p.toLowerCase() ? "huruf kecil" : "huruf besar"}`, `Insert ${p}, ${p === p.toLowerCase() ? "small letters" : "capital letters"}`)}>
                {p}
              </button>
            ))}
          </div>
          <p className={styles.derived}>
            {t("Tombol berhuruf besar memberi huruf besar:", "A button with capitals gives capitals:")} {CAPITALS} {t("jadi", "becomes")} <strong>{fillPattern(CAPITALS, EXAMPLE).text}</strong>, {SMALL} {t("jadi", "becomes")} <strong>{fillPattern(SMALL, EXAMPLE).text}</strong>.
          </p>
        </div>
        {!unknown.length && (
          <p className={styles.derived} aria-live="polite">
            {pattern.trim() ? (
              <>
                {t("Hasilnya untuk", "The result for")} {EXAMPLE.nama}{t(", penerobos Sydney 1 dengan KI", ", penerobos of Sydney 1 with the KI")} {EXAMPLE.ki}: <strong>{fillPattern(pattern.trim(), EXAMPLE).text}</strong>
              </>
            ) : (
              <>
                {t("Hasilnya acak, misalnya", "The result is random, such as")} <strong>{RANDOM}</strong>
              </>
            )}
          </p>
        )}
      </ActionForm>
    </>
  );
}
