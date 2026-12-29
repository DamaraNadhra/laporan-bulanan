"use client";

import clsx from "clsx";
import type { ComponentProps } from "react";
import { Frame, useField, type FieldText } from "./field";
import { Icon } from "./icons";
import field from "./field.module.css";
import styles from "./select-field.module.css";

export interface Option {
  value: string;
  label: string;
}

/** A native select, which opens the phone's own picker. */
export function SelectField({
  label,
  hint,
  error,
  optional,
  options,
  placeholder,
  className,
  ...props
}: ComponentProps<"select"> & FieldText & { options: Option[]; /** Shown while nothing is chosen. */ placeholder?: string }) {
  const { id, control } = useField({ hint, error });
  return (
    <Frame {...{ id, label, hint, error, optional }} required={props.required} spoken>
      <div className={styles.box}>
        <select className={clsx(field.input, styles.select, className)} {...props} {...control}>
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className={styles.arrow}>
          <Icon name="chevron-right" size={20} />
        </span>
      </div>
    </Frame>
  );
}
