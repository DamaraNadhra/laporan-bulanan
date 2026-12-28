"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import type { Button } from "./button";
import { StatusButton } from "./status-button";

/** The submit button of a form with a server action. Shows `pendingLabel` and blocks a second press while it runs. */
export function SubmitButton({ pendingLabel, children, ...props }: ComponentProps<typeof Button> & { pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <StatusButton type="submit" state={pending ? "pending" : "idle"} pendingLabel={pendingLabel} {...props}>
      {children}
    </StatusButton>
  );
}
