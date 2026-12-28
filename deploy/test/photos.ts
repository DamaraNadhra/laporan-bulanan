/**
 * Photos like a phone makes them, for deploy/test/run.sh: tsx deploy/test/photos.ts <folder>.
 * biasa.jpg is an ordinary one of 12 megapixels. besar.jpg has 48 megapixels and is just below the limit of 10 MB.
 */
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const folder = process.argv[2];
if (!folder) throw new Error("Usage: photos.ts <folder>");

async function photo(name: string, [width, height]: [number, number], scale: number, quality: number, contrast: number) {
  const noise = sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } }).linear(contrast, 128 * (1 - contrast));
  const { size } = await noise.resize(width * scale, height * scale, { kernel: "cubic" }).jpeg({ quality }).toFile(`${folder}/${name}`);
  console.log(`${name}: ${width * scale} x ${height * scale}, ${(size / 1024 / 1024).toFixed(1)} MB`);
  if (size > 10 * 1024 * 1024) throw new Error("Too large for the app");
}

await photo("biasa.jpg", [1008, 756], 4, 80, 0.5);
await photo("besar.jpg", [1008, 756], 8, 75, 1);
