// Downloads the two models that check photos, once, and makes sure they are exactly the files that were measured (docs/foto.md).
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const FOLDER = process.env.PHOTO_MODELS || "models";
const CLASSIFIER = "https://huggingface.co/OwenElliott/image-safety-classifier-l/resolve/a45ace3b3c9ab19aa8c777377c00c3c8a88fc92a";
const SIGLIP = "https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/resolve/dedd1e35000301332db9d8d769b3c0f9d5af72ad";
const MODELS = [
  {
    file: "image-safety-classifier-l.onnx",
    from: `${CLASSIFIER}/onnx/image-safety-classifier-l.onnx`,
    sha256: "1430a5ec72b5f81165b19f352c7183765177b91723c4073df302231de3d91ff3",
    licences: ["LICENSE", "LICENSE-APACHE-SwiftFormer"].map((name) => `${CLASSIFIER}/${name}`),
  },
  {
    file: "siglip2-base-vision-int8.onnx",
    from: `${SIGLIP}/onnx/vision_model_int8.onnx`,
    sha256: "0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70",
    licences: [],
  },
];

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const download = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};

await mkdir(FOLDER, { recursive: true });
for (const { file, from, sha256: expected, licences } of MODELS) {
  const target = path.join(FOLDER, file);
  const have = await readFile(target).catch(() => null);
  if (have && sha256(have) === expected) continue;
  const bytes = await download(from);
  if (sha256(bytes) !== expected) throw new Error(`${file} is not the expected file`);
  for (const licence of licences) await writeFile(path.join(FOLDER, path.basename(licence)), await download(licence));
  await writeFile(`${target}.tmp`, bytes);
  await rename(`${target}.tmp`, target);
  console.log(`Stored ${target}.`);
}
