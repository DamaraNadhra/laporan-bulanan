"use client";

import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from "react";
import type { ItemKey } from "@/lib/report/types";
import styles from "./sheet-parts.module.css";

/** An item of the report, which its section on the sheet has as `data-part`, or the whole sheet. */
export type SheetPart = ItemKey | "sheet";

/** One press. Its boxes are shares of the sheet, so they stay right when the window and the sheet change size. */
type Lit = { press: number; boxes: { left: string; top: string; width: string; height: string; fontSize: string }[] };

const Parts = createContext<{ sheet: RefObject<HTMLDivElement | null>; lit: Lit | null; show: (part: SheetPart) => void; clear: () => void } | null>(null);

function useParts() {
  const parts = useContext(Parts);
  if (!parts) throw new Error("SheetParts is missing around this");
  return parts;
}

/** The box is a little larger than the section. */
const EDGE = 12;

const share = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** Around a list of `PartButton` and the `PartsSheet` they point to. */
export function SheetParts({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<Lit | null>(null);
  const show = (part: SheetPart) => {
    const ground = sheet.current;
    const section = ground?.querySelector(part === "sheet" ? "[data-paper]" : `[data-part="${part}"]`);
    if (!ground || !section) return;
    const whole = ground.getBoundingClientRect();
    const { fontSize } = getComputedStyle(section);
    // The fullest report has three columns of text, where one section can be in two of them.
    const boxes = [...section.getClientRects()].map((r) => ({
      left: share(r.left - whole.left, whole.width),
      top: share(r.top - whole.top, whole.height),
      width: share(r.width, whole.width),
      height: share(r.height, whole.height),
      fontSize,
    }));
    setLit((last) => ({ press: (last?.press ?? 0) + 1, boxes }));
    const { top, bottom, height } = section.getBoundingClientRect();
    if (top >= EDGE && bottom <= innerHeight - EDGE) return;
    section.scrollIntoView({
      // A whole sheet can be higher than a low window: then from its top.
      block: height > innerHeight - 150 ? "start" : "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  return <Parts value={{ sheet, lit, show, clear: () => setLit(null) }}>{children}</Parts>;
}

/** Lights its part of the sheet up for three seconds. */
export function PartButton({ part, className, children }: { part: SheetPart; className?: string; children: ReactNode }) {
  const { show } = useParts();
  return (
    <button type="button" className={className} data-shows={part} onClick={() => show(part)}>
      {children}
    </button>
  );
}

/** The sheet, with what is lit up as a layer over it: nothing on the sheet itself changes, and no PDF has it. */
export function PartsSheet({ className, children }: { className?: string; children: ReactNode }) {
  const { sheet, lit, clear } = useParts();
  return (
    <div ref={sheet} className={className} style={{ position: "relative" }}>
      {children}
      {lit?.boxes.map((box, i) => <div key={`${lit.press} ${i}`} aria-hidden className={styles.lit} style={box} onAnimationEnd={clear} />)}
    </div>
  );
}
