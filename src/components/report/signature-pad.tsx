"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { BOX, strokePath, type Signature, type Stroke } from "@/lib/report/signature";
import { liftSignature } from "./signature-flight";
import styles from "./signature-pad.module.css";

/** Closer than this to the last point adds nothing to the line. */
const APART = 4;
/** What one press of an arrow key draws. */
const STEP = 25;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const within = (n: number, max: number) => Math.min(max, Math.max(0, Math.round(n)));

interface Pen {
  x: number;
  y: number;
  /** The next arrow continues the last line. */
  down: boolean;
}

/**
 * Where the KI signs with a finger, a pen, a mouse or the arrow keys. The lines are kept in the units of `BOX`, so they
 * stay as they are when the phone turns.
 */
export function SignaturePad({ value, onChange, problem }: { value: Signature; onChange: (change: (before: Signature) => Signature) => void; problem: string | null }) {
  const t = useT();
  const pad = useRef<HTMLDivElement>(null);
  const latest = useRef(value);
  const live = useRef<SVGPathElement>(null);
  const drawing = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const [pen, setPen] = useState<Pen | null>(null);
  const id = useId();

  // The line under the finger is written straight to the page. It goes once the finished line has taken its place.
  useLayoutEffect(() => {
    latest.current = value;
    if (!drawing.current) live.current?.setAttribute("d", "");
  }, [value]);

  useLayoutEffect(() => {
    const box = pad.current;
    return () => {
      if (box) liftSignature(box, latest.current);
    };
  }, []);

  const add = (e: PointerEvent<HTMLElement>) => {
    const line = drawing.current;
    if (!line) return;
    const box = e.currentTarget.getBoundingClientRect();
    const moves = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of moves.length ? moves : [e]) {
      const x = within(((clientX - box.left) / box.width) * BOX.width, BOX.width);
      const y = within(((clientY - box.top) / box.height) * BOX.height, BOX.height);
      const [lastX = -APART, lastY = -APART] = line.stroke.slice(-2);
      if (Math.hypot(x - lastX, y - lastY) >= APART) line.stroke.push(x, y);
    }
    live.current?.setAttribute("d", strokePath(line.stroke));
  };

  const finish = (e: PointerEvent) => {
    const line = drawing.current;
    if (line?.pointer !== e.pointerId) return;
    drawing.current = null;
    onChange((before) => [...before, line.stroke]);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const arrow = ARROWS[e.key];
    if (!arrow || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const from = pen ?? { x: BOX.width / 4, y: BOX.height / 2, down: false };
    const x = within(from.x + arrow[0] * STEP, BOX.width);
    const y = within(from.y + arrow[1] * STEP, BOX.height);
    const continues = from.down && value.length > 0;
    setPen({ x, y, down: !e.shiftKey });
    if (e.shiftKey) return;
    onChange((before) => (continues ? [...before.slice(0, -1), [...(before.at(-1) ?? []), x, y]] : [...before, [from.x, from.y, x, y]]));
  };

  return (
    <div>
      <div
        ref={pad}
        className={clsx(styles.pad, problem && styles.missing)}
        // A line down must not close the panel this is in.
        data-base-ui-swipe-ignore
        role="application"
        tabIndex={0}
        aria-label={t("Kotak tanda tangan", "Signature box")}
        aria-describedby={`${id}-keys ${id}-problem`}
        onPointerDown={(e) => {
          if (drawing.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = { pointer: e.pointerId, stroke: [] };
          setPen(null);
          add(e);
        }}
        onPointerMove={(e) => drawing.current?.pointer === e.pointerId && add(e)}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onKeyDown={onKeyDown}
        onBlur={() => setPen(null)}
      >
        <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} aria-hidden>
          <path className={styles.base} d={`M80 390h${BOX.width - 160}`} />
          {value.map((stroke, i) => (
            <path key={i} d={strokePath(stroke)} />
          ))}
          <path ref={live} />
          {pen && <circle cx={pen.x} cy={pen.y} r={12} />}
        </svg>
        <p id={`${id}-problem`} role="status" className={styles.problem}>
          {problem}
        </p>
      </div>
      <p id={`${id}-keys`} className={styles.keys}>
        {t("Tombol panah menggambar garis. Shift dan panah memindahkan pena.", "The arrow keys draw a line. Shift and the arrows move the pen.")}
      </p>
    </div>
  );
}
