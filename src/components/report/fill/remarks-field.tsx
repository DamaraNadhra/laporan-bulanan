"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { OptionalMark } from "@/components/ui/required";
import { tidy } from "@/lib/report/edit";
import styles from "./fill.module.css";

const REASONS = [
  { label: "Mudik Lebaran", text: "Banyak yang izin karena mudik Lebaran." },
  { label: "Libur sekolah", text: "Libur sekolah, banyak yang ke luar kota." },
];
const MAX = 500;

/** The explanation the KI reads. `asked` is true when a figure looks odd. */
export function RemarksField({
  value,
  onChange,
  asked,
  withReasons = false,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  asked: boolean;
  withReasons?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  // Follow a change made elsewhere, but keep the space someone just typed at the end.
  if (value !== seen) {
    setSeen(value);
    if (tidy(text) !== value) setText(value ?? "");
  }
  const write = (next: string) => {
    const short = next.slice(0, MAX);
    setText(short);
    onChange(short);
  };
  const toggle = (reason: string) =>
    write(
      text.includes(reason)
        ? text.replace(reason, "").replace(/ {2,}/g, " ").trim()
        : [text.trim(), reason].filter(Boolean).join(" "),
    );
  return (
    <div>
      <label className={styles.remarksLabel} htmlFor={id}>
        <Icon name="message-square-text" size={20} />
        <span>
          {asked ? "Kalau sudah benar, apa sebabnya?" : "Catatan"}
          <OptionalMark />
        </span>
      </label>
      {withReasons && asked && (
        <div className={styles.chips}>
          {REASONS.map((r) => (
            <button key={r.label} type="button" className={styles.chip} aria-pressed={text.includes(r.text)} onClick={() => toggle(r.text)}>
              {r.label}
            </button>
          ))}
        </div>
      )}
      <textarea id={id} className={styles.text} rows={3} maxLength={MAX} value={text} onChange={(e) => write(e.target.value)} />
    </div>
  );
}
