"use client";

import { useT } from "#use-t";
import { useState } from "react";
import { Button } from "./button";
import { DrawnCheck } from "./drawn-check";

/** Copies `text`, and says so. When the browser refuses, it asks to copy by hand, since the text is on the page anyway. */
export function CopyButton({ text, children }: { text: string; children: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <Button
      tone="outline"
      icon={state === "copied" ? undefined : "copy"}
      onClick={() =>
        navigator.clipboard
          ? navigator.clipboard.writeText(text).then(
              () => setState("copied"),
              () => setState("failed"),
            )
          : setState("failed")
      }
    >
      {state === "copied" && <DrawnCheck />}
      <span aria-live="polite">{state === "copied" ? t("Sudah disalin", "Copied") : state === "failed" ? t("Tidak bisa, salin manual", "Not possible, copy it by hand") : children}</span>
    </Button>
  );
}
