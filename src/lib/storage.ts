import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

/**
 * Uploaded files, on disk under STORAGE_DIR (`.data/files` when unset). The database holds only the key.
 * Never hand a key or path to the browser: serve files through a route that asks lib/permissions.ts first.
 */
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR || ".data/files");

function pathOf(key: string) {
  if (!/^[a-z]+\/[a-z0-9-]+\.[a-z0-9]+$/.test(key)) throw new Error(`Not a storage key: ${key}`);
  return path.join(/* turbopackIgnore: true */ root(), key);
}

/** Writes to a temporary name first, so a crash never leaves half a file under a real key. */
export async function saveFile(key: string, bytes: Uint8Array) {
  const target = pathOf(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, bytes, { flag: "wx" });
  await rename(`${target}.tmp`, target);
}

/** Null when the file is gone. */
export async function openFile(key: string): Promise<{ size: number; stream: ReadableStream<Uint8Array> } | null> {
  const target = pathOf(key);
  const info = await stat(target).catch(() => null);
  if (!info?.isFile()) return null;
  return { size: info.size, stream: Readable.toWeb(createReadStream(target)) as ReadableStream<Uint8Array> };
}

export async function deleteFile(key: string) {
  await rm(pathOf(key), { force: true });
}
