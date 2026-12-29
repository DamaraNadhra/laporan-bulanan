"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import { useId, useState, type ComponentProps } from "react";
import { parseCount, parsePercent } from "@/lib/report/format";
import { Icon } from "./icons";
import { OptionalMark, RequiredMark } from "./required";
import styles from "./field.module.css";

export interface FieldText {
  label: string;
  hint?: string;
  error?: string | null;
  /** May stay empty, and says so. A field with `required` gets the asterisk. */
  optional?: boolean;
}

/** An empty required field shows its own colour from the start, which takes a placeholder to recognise in CSS. */
const emptyMark = (props: { required?: boolean; placeholder?: string }) => props.placeholder ?? (props.required ? " " : undefined);

export function useField({ hint, error }: Pick<FieldText, "hint" | "error">) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return { id, control: { id, "aria-describedby": describedBy, "aria-invalid": Boolean(error) } };
}

export function Frame({ id, label, hint, error, optional, required, spoken, children }: FieldText & { id: string; required?: boolean; spoken?: boolean; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
        {required && <RequiredMark spoken={spoken} />}
        {optional && <OptionalMark />}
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

export function TextField({ label, hint, error, optional, className, ...props }: ComponentProps<"input"> & FieldText) {
  const { id, control } = useField({ hint, error });
  return (
    <Frame {...{ id, label, hint, error, optional }} required={props.required}>
      <input className={clsx(styles.input, className)} {...props} placeholder={emptyMark(props)} {...control} />
    </Frame>
  );
}

export function PasswordField({ label, hint, error, optional, className, ...props }: Omit<ComponentProps<"input">, "type"> & FieldText) {
  const t = useT();
  const { id, control } = useField({ hint, error });
  const [shown, setShown] = useState(false);
  return (
    <Frame {...{ id, label, hint, error, optional }} required={props.required}>
      <div className={styles.box}>
        <input
          className={clsx(styles.input, styles.withToggle, className)}
          type={shown ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...props}
          placeholder={emptyMark(props)}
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

export function TextArea({ label, hint, error, optional, className, ...props }: ComponentProps<"textarea"> & FieldText) {
  const { id, control } = useField({ hint, error });
  return (
    <Frame {...{ id, label, hint, error, optional }} required={props.required}>
      <textarea className={clsx(styles.input, className)} rows={3} {...props} placeholder={emptyMark(props)} {...control} />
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
  required = false,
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
  /** While empty it is blue and says "isi". */
  required?: boolean;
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
        // Not the attribute itself, which makes browsers call an empty field invalid.
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        data-empty={(required && text === "") || undefined}
        placeholder={required ? t("isi", "fill in") : undefined}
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
