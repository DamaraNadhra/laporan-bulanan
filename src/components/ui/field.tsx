"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import { useId, useState, type ComponentProps } from "react";
import { parseCount, parsePercent } from "@/lib/report/format";
import { Icon } from "./icons";
import styles from "./field.module.css";

export interface FieldText {
  label: string;
  hint?: string;
  error?: string | null;
}

export function useField({ hint, error }: Pick<FieldText, "hint" | "error">) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return { id, control: { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined } };
}

export function Frame({ id, label, hint, error, children }: FieldText & { id: string; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className={styles.error} id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, hint, error, className, ...props }: ComponentProps<"input"> & FieldText) {
  const { id, control } = useField({ hint, error });
  return (
    <Frame {...{ id, label, hint, error }}>
      <input className={clsx(styles.input, className)} {...props} {...control} />
    </Frame>
  );
}

export function PasswordField({ label, hint, error, className, ...props }: Omit<ComponentProps<"input">, "type"> & FieldText) {
  const t = useT();
  const { id, control } = useField({ hint, error });
  const [shown, setShown] = useState(false);
  return (
    <Frame {...{ id, label, hint, error }}>
      <div className={styles.box}>
        <input
          className={clsx(styles.input, styles.withToggle, className)}
          type={shown ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...props}
          {...control}
        />
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setShown(!shown)}
          aria-label={shown ? t("Sembunyikan kata sandi", "Hide password") : t("Tampilkan kata sandi", "Show password")}
        >
          <Icon name={shown ? "eye-off" : "eye"} />
        </button>
      </div>
    </Frame>
  );
}

export function TextArea({ label, hint, error, className, ...props }: ComponentProps<"textarea"> & FieldText) {
  const { id, control } = useField({ hint, error });
  return (
    <Frame {...{ id, label, hint, error }}>
      <textarea className={clsx(styles.input, className)} rows={3} {...props} {...control} />
    </Frame>
  );
}

const toText = (n: number | null, t: Translate) => (n === null ? "" : String(n).replace(".", t(",", ".")));

/**
 * A number of people or a percentage. Anything that could not become one is refused while typing.
 * `onChange` gets null while the field is empty or unfinished. Label it with `aria-label` or a `<label htmlFor>`.
 */
export function NumberField({
  kind,
  value,
  onChange,
  big = false,
  invalid = false,
  flagged = false,
  ...props
}: Omit<ComponentProps<"input">, "type" | "value" | "onChange"> & {
  kind: "count" | "percent";
  value: number | null;
  onChange: (value: number | null) => void;
  /** The large figure on the green ground. */
  big?: boolean;
  invalid?: boolean;
  /** Amber: worth a second look. */
  flagged?: boolean;
}) {
  const t = useT();
  const parse = kind === "percent" ? parsePercent : parseCount;
  const [text, setText] = useState(toText(value, t));
  const [writtenIn, setWrittenIn] = useState(t.lang);
  const [seen, setSeen] = useState(value);
  // Follow a value changed from outside, but keep "5," while someone is typing 5,6.
  if (value !== seen) {
    setSeen(value);
    if (parse(text) !== value) setText(toText(value, t));
  }
  // The comma of 5,6 becomes a point in English. What is still being typed stays.
  if (t.lang !== writtenIn) {
    setWrittenIn(t.lang);
    if (value !== null && parse(text) === value) setText(toText(value, t));
  }
  return (
    <span className={clsx(styles.number, big && styles.big)}>
      <input
        className={styles.numberInput}
        type="text"
        inputMode={kind === "percent" ? "decimal" : "numeric"}
        autoComplete="off"
        enterKeyHint="next"
        aria-invalid={invalid || undefined}
        data-flagged={flagged || undefined}
        data-long={text.length > 3 || undefined}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const typed = e.target.value.trim();
          const unfinished = typed === "" || (kind === "percent" && /^\d{1,3}[.,]$/.test(typed) && parse(typed.slice(0, -1)) !== null);
          if (!unfinished && parse(typed) === null) return;
          const next = unfinished ? (typed === "" ? null : parse(typed.slice(0, -1))) : parse(typed);
          setText(typed);
          setSeen(next);
          onChange(next);
        }}
        {...props}
      />
      {kind === "percent" && <span className={styles.unit}>%</span>}
    </span>
  );
}
