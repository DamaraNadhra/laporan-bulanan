import { z } from "zod";

/** The box to sign in. Points are in these units, whatever the size of the screen. */
export const BOX = { width: 1000, height: 500 } as const;

const MAX_STROKES = 200;
const MAX_POINTS = 8000;

/** One line without lifting the pen, as x, y, x, y. */
export type Stroke = number[];
/** Only numbers, so a signature can never carry anything else into a page or a PDF. */
export type Signature = Stroke[];

const units = z.number().int().min(0).max(BOX.width);

export const signatureSchema = z
  .array(
    z
      .array(units)
      .min(2)
      .refine((s) => s.length % 2 === 0 && s.every((n, i) => i % 2 === 0 || n <= BOX.height)),
  )
  .max(MAX_STROKES)
  .refine((s) => s.reduce((n, stroke) => n + stroke.length / 2, 0) <= MAX_POINTS);

function bounds(signature: Signature) {
  const xs = signature.flatMap((s) => s.filter((_, i) => i % 2 === 0));
  const ys = signature.flatMap((s) => s.filter((_, i) => i % 2 === 1));
  const low = (all: number[]) => all.reduce((a, b) => Math.min(a, b), Infinity);
  const high = (all: number[]) => all.reduce((a, b) => Math.max(a, b), -Infinity);
  return { left: low(xs), top: low(ys), width: high(xs) - low(xs), height: high(ys) - low(ys) };
}

/** False for an empty box and for a dot or slip of the finger. A line or a cross is a signature. */
export function isSigned(signature: Signature): boolean {
  if (!signature.length) return false;
  const { width, height } = bounds(signature);
  return Math.max(width, height) >= BOX.width / 10;
}

/** The `d` of a path. The line bends through the middle between every two points. */
export function strokePath(stroke: Stroke): string {
  const point = (i: number): [number, number] => [stroke[2 * i] ?? 0, stroke[2 * i + 1] ?? 0];
  const count = stroke.length / 2;
  const [x, y] = point(0);
  if (count === 1) return `M${x} ${y}h0`;
  let d = `M${x} ${y}`;
  for (let i = 1; i < count - 1; i++) {
    const [ax, ay] = point(i);
    const [bx, by] = point(i + 1);
    d += `Q${ax} ${ay} ${(ax + bx) / 2} ${(ay + by) / 2}`;
  }
  const [endX, endY] = point(count - 1);
  return `${d}L${endX} ${endY}`;
}

/** The `viewBox` around what was drawn, so a small signature is not lost in an empty box. */
export function signatureView(signature: Signature): string {
  const { left, top, width, height } = bounds(signature);
  const room = 12;
  return [left - room, top - room, width + 2 * room, height + 2 * room].join(" ");
}
