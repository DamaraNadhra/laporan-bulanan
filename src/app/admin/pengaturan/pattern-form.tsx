"use client";

import { useRef, useState } from "react";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { fillPattern, unknownFields, type PatternField } from "@/lib/auth/password-pattern";
import { setPatternAction } from "./actions";

const EXAMPLE = { peran: "penerobos", kelompok: "Sydney 1", nama: "Contoh Nama", ki: "Contoh Imam" };
const PARTS: { field: PatternField; label: string }[] = [
  { field: "ki", label: "Nama KI" },
  { field: "nama", label: "Nama orangnya" },
  { field: "kelompok", label: "Kelompok" },
  { field: "peran", label: "Peran" },
];

export function PatternForm({ pattern: saved }: { pattern: string }) {
  const [pattern, setPattern] = useState(saved);
  const input = useRef<HTMLInputElement>(null);
  const unknown = unknownFields(pattern);

  function insert(field: PatternField) {
    const at = input.current?.selectionStart ?? pattern.length;
    const end = input.current?.selectionEnd ?? at;
    setPattern(`${pattern.slice(0, at)}{${field}}${pattern.slice(end)}`);
    input.current?.focus();
  }

  return (
    <>
      <p className={styles.intro}>
        Dipakai saat membuat akun dan mengatur ulang kata sandi. Tulis kata atau angka apa saja, lalu sisipkan bagian yang berbeda di
        tiap akun. Kosongkan supaya setiap kata sandi dibuat acak.
      </p>
      <ActionForm action={setPatternAction} submit="Simpan pola">
        <TextField
          ref={input}
          label="Pola"
          name="pattern"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          maxLength={100}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={unknown.length ? `Bagian ${unknown.join(", ")} tidak dikenal.` : null}
        />
        <div className={styles.chips}>
          {PARTS.map((p) => (
            <button key={p.field} type="button" className={styles.chip} onClick={() => insert(p.field)}>
              + {p.label}
            </button>
          ))}
        </div>
        {pattern.trim() && !unknown.length && (
          <p className={styles.derived} aria-live="polite">
            Contoh untuk penerobos Sydney 1 bernama {EXAMPLE.nama}, dengan KI bernama {EXAMPLE.ki}:{" "}
            <strong>{fillPattern(pattern.trim(), EXAMPLE).text}</strong>
          </p>
        )}
      </ActionForm>
    </>
  );
}
