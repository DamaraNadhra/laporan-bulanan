import sharp, { type Sharp } from "sharp";
import { runInWorker } from "./worker";

/** Longest side of what is kept: enough for a full A4 page, small enough for a phone. */
const FULL_SIDE = 2000;
const SMALL_SIDE = 480;
/** JPEG is shrunk while it is read. The others are unpacked whole, so a small file could otherwise fill the memory. */
const MAX_PIXELS = { jpeg: 210_000_000, other: 51_000_000 };

export type PhotoFormat = "jpeg" | "png" | "webp" | "avif" | "heic";

/** Looks at the bytes. The file name and what the browser says about the type are not trusted. */
export function photoFormat(bytes: Uint8Array): PhotoFormat | null {
  const text = (from: number, to: number) => Buffer.from(bytes.subarray(from, to)).toString("latin1");
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (text(1, 4) === "PNG" && bytes[0] === 0x89) return "png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (text(4, 8) !== "ftyp") return null;
  const brands = text(8, Math.min(64, Buffer.from(bytes.subarray(0, 4)).readUInt32BE(0)));
  if (brands.includes("avif")) return "avif";
  return /hei[cxms]|hev[cxms]|mif1|msf1/.test(brands) ? "heic" : null;
}

export interface CleanPhoto {
  full: Buffer;
  small: Buffer;
  width: number;
  height: number;
}

async function open(bytes: Uint8Array, format: PhotoFormat): Promise<Sharp> {
  if (format === "heic") {
    const { data, width, height } = await runInWorker("decodeHeic", { bytes, maxPixels: MAX_PIXELS.other });
    return sharp(data, { raw: { width, height, channels: 4 } });
  }
  return sharp(bytes, { failOn: "error", limitInputPixels: format === "jpeg" ? MAX_PIXELS.jpeg : MAX_PIXELS.other }).autoOrient();
}

/**
 * Makes a new JPEG from the pixels alone. The original is never stored, so its location, time and camera are gone,
 * and so is anything else hidden in the file. Throws when it is not a readable photo.
 */
export async function cleanPhoto(bytes: Uint8Array): Promise<CleanPhoto> {
  const format = photoFormat(bytes);
  if (!format) throw new Error("Not a supported photo format");
  const { data: full, info } = await (await open(bytes, format))
    .resize({ width: FULL_SIDE, height: FULL_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  const small = await sharp(full)
    .resize({ width: SMALL_SIDE, height: SMALL_SIDE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  return { full, small, width: info.width, height: info.height };
}
