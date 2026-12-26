/** Large photos, as heavy as a phone makes them: tsx deploy/test/photos.ts <folder>. 48 megapixels, below the limit of 10 MB. */
import { randomBytes } from "node:crypto";
import sharp from "sharp";

const folder = process.argv[2];
if (!folder) throw new Error("Usage: photos.ts <folder>");
const [width, height] = [1008, 756];
const noise = sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } });
const { size } = await noise.resize(width * 8, height * 8, { kernel: "cubic" }).jpeg({ quality: 75 }).toFile(`${folder}/besar.jpg`);
console.log(`besar.jpg: ${(size / 1024 / 1024).toFixed(1)} MB`);
if (size > 10 * 1024 * 1024) throw new Error("Too large for the app");
