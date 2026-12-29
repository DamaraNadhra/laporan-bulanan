"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { RequiredMark } from "./required";
import styles from "./choice-field.module.css";

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: ReactNode;
  icon?: IconName;
}

/** One of a few options, always required, that each need a word of explanation. For a long list use `SelectField`. */
export function ChoiceField<T extends string>({
  label,
  name,
  value,
  onChange,
  choices,
}: {
  label: string;
  name: string;
  value: T | null;
  onChange: (value: T) => void;
  choices: Choice<T>[];
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        {label}
        <RequiredMark spoken />
      </legend>
      {choices.map((c) => (
        <label key={c.value} className={styles.choice}>
          <input
            className={styles.input}
            type="radio"
            name={name}
            value={c.value}
            checked={value === c.value}
            onChange={() => onChange(c.value)}
            required
          />
          <span className={styles.mark} aria-hidden />
          <span className={styles.text}>
            <strong>{c.label}</strong>
            {c.hint && (
              <span className={styles.hint}>
                {c.icon && <Icon name={c.icon} size={16} />}
                {c.hint}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
