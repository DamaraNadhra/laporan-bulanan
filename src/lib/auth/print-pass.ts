import "server-only";
import { randomBytes } from "node:crypto";

/** The cookie our own Chromium shows instead of a session, when it prints a page for someone who is not here. */
export const PRINT_COOKIE = "laporan_cetak";

const LASTS_MS = 2 * 60_000;

interface Pass {
  userId: number;
  /** The one page it opens. */
  path: string;
  until: number;
}

const store = globalThis as unknown as { __laporanPrintPasses?: Map<string, Pass> };
const passes = (store.__laporanPrintPasses ??= new Map<string, Pass>());

/**
 * A pass to read one page as this person while `work` runs. It exists only in the memory of this process, so it is worth
 * nothing in the database, in another copy of the app, or after a restart. It is not a login: only pages that ask for
 * `printable` accept it, and no action does.
 */
export async function withPrintPass<T>(userId: number, path: string, work: (token: string) => Promise<T>): Promise<T> {
  const token = randomBytes(32).toString("base64url");
  passes.set(token, { userId, path, until: Date.now() + LASTS_MS });
  try {
    return await work(token);
  } finally {
    passes.delete(token);
  }
}

/** Null for a pass that is unknown, over, or too old. */
export function readPrintPass(token: string | undefined): Pick<Pass, "userId" | "path"> | null {
  const pass = token ? passes.get(token) : undefined;
  return pass && Date.now() < pass.until ? pass : null;
}
