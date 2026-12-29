"use client";

import { useT } from "#use-t";
import { both, onlyIndonesian } from "@/lib/language";
import { useId, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { OptionalMark } from "@/components/ui/required";
import { tidy } from "@/lib/report/edit";
import styles from "./fill.module.css";

/** The button is in both languages, the sentence it adds is not: it becomes part of the report. */
const REASONS = [
  { label: both("Mudik Lebaran", "Going home for Lebaran"), text: onlyIndonesian("Banyak yang izin karena mudik Lebaran.") },
  { label: both("Libur sekolah", "School holidays"), text: onlyIndonesian("Libur sekolah, banyak yang ke luar kota.") },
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
  const t = useT();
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
          {asked ? t("Kalau sudah benar, apa sebabnya?", "If it is right, what is the reason?") : t("Catatan", "Note")}
          <OptionalMark />
        </span>
      </label>
      {withReasons && asked && (
        <div className={styles.chips}>
          {REASONS.map((r) => (
            <button key={r.text} type="button" className={styles.chip} aria-pressed={text.includes(r.text)} onClick={() => toggle(r.text)}>
              {t(r.label)}
            </button>
          ))}
        </div>
      )}
      <textarea id={id} className={styles.text} rows={3} maxLength={MAX} value={text} onChange={(e) => write(e.target.value)} />
    </div>
  );
}
