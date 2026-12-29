"use client";

import { useT } from "#use-t";
import { onlyIndonesian } from "@/lib/language";
import { useRef, useState } from "react";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { fillPattern, unknownFields } from "@/lib/auth/password-pattern";
import { setPatternAction } from "./actions";

const EXAMPLE = { peran: "penerobos", kelompok: "Sydney 1", nama: onlyIndonesian("Contoh Nama"), ki: onlyIndonesian("Contoh Imam") };
/** With and without capitals. */
const PARTS = ["{Nama KI}", "{nama ki}", "{Nama}", "{nama}", "{Kelompok}", "{kelompok}", "{Peran}", "{peran}"];
const [CAPITALS, SMALL] = PARTS as [string, string];

export function PatternForm({ pattern: saved }: { pattern: string }) {
  const t = useT();
  const [pattern, setPattern] = useState(saved);
  const input = useRef<HTMLInputElement>(null);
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
        {t("Dipakai saat membuat akun dan mengatur ulang kata sandi. Tulis kata atau angka apa saja, lalu sisipkan bagian yang berbeda di tiap akun. Kosongkan supaya setiap kata sandi dibuat acak.", "Used when you create an account or reset a password. Write any words or numbers, then insert the parts that differ for each account. Leave it empty to make every password random.")}
      </p>
      <ActionForm action={setPatternAction} submit={t("Simpan pola", "Save pattern")}>
        <TextField
          ref={input}
          label={t("Pola", "Pattern")}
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
        <div className={styles.chips}>
          {PARTS.map((p) => (
            <button key={p} type="button" className={styles.chip} onClick={() => insert(p)} aria-label={t(`Sisipkan ${p}, ${p === p.toLowerCase() ? "huruf kecil" : "huruf besar"}`, `Insert ${p}, ${p === p.toLowerCase() ? "small letters" : "capital letters"}`)}>
              {p}
            </button>
          ))}
        </div>
        <p className={styles.derived}>
          {t("Huruf besar ikut menentukan:", "Capital letters matter:")} <strong>{CAPITALS}</strong> {t("menjadi", "becomes")} {fillPattern(CAPITALS, EXAMPLE).text},{" "}
          <strong>{SMALL}</strong> {t("menjadi", "becomes")} {fillPattern(SMALL, EXAMPLE).text}{t(". Spasi di nama dihapus.", ". Spaces in names are left out.")}
        </p>
        {pattern.trim() && !unknown.length && (
          <p className={styles.derived} aria-live="polite">
            {t("Contoh untuk penerobos Sydney 1 bernama", "Example for the penerobos of Sydney 1, called")} {EXAMPLE.nama}{t(", dengan KI bernama", ", with a KI called")} {EXAMPLE.ki}:{" "}
            <strong>{fillPattern(pattern.trim(), EXAMPLE).text}</strong>
          </p>
        )}
      </ActionForm>
    </>
  );
}
