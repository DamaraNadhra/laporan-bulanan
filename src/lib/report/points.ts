import { MAX_BULLET_LENGTH, MAX_BULLETS } from "./types";

/** Lines as points, as far as there is `room`. `notice` tells the person what did not fit, so nothing disappears silently. */
export function splitPoints(lines: string[], room: number): { points: string[]; notice: string | null } {
  const kept = lines.slice(0, room);
  const left = lines.length - kept.length;
  const notes = [
    left > 0 && `Paling banyak ${MAX_BULLETS} poin, jadi ${left} baris terakhir tidak masuk.`,
    kept.some((line) => line.length > MAX_BULLET_LENGTH) && `Poin yang panjang dipotong di ${MAX_BULLET_LENGTH} huruf.`,
  ].filter(Boolean);
  return { points: kept.map((line) => line.slice(0, MAX_BULLET_LENGTH)), notice: notes.join(" ") || null };
}
